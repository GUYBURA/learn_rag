// Agentic RAG: an LLM agent loops through think → act → observe → judge. Each round it reads the question and its
// context so far, picks one of three tools and what to give it, adds what the tool returns to its context, and judges
// whether that is enough. It answers once it judges so, or when its rounds are spent, and then says the answer is
// incomplete. Unlike Corrective, no branch is fixed in advance: the agent chooses its own next step.
//
// The agent's thoughts, tool choices and judgments are scripted (data/source/agent.json), as are the product table and
// the web results. search_docs is the real dense retriever, run on a registered query, and the answer is chosen by the
// evidence really in the context.

import { getQuery, getSearchResults, getStrips } from '../../data/fixtures'
import { MAX_AGENT_ROUNDS, type Chunk, type Fixtures, type QueryId, type ToolCall, type ToolName } from '../../data/types'
import { REVEAL_MS_PER_TOKEN } from '../../engine/timing'
import type { ContextItem, FlowGraph, Pipeline, Round, Step, StepPayload, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { rankByScore } from '../../retrieval/rank'
import { buildPrompt, CONTEXT_CHUNKS, docTitle, generate, PRODUCT_TABLE, type Passage } from '../generate'
import { promptItems, triadNode, triadStep } from '../triad'
import { LLM_CALLS as NAIVE_LLM_CALLS } from '../naive'

export type AgenticParams = { maxIterations: number }

export const ITERATIONS_RANGE = { min: 1, max: MAX_AGENT_ROUNDS } as const
export const CHUNK_SIZE = 'M' // every pipeline but Naive is locked to M
export const SEARCH_K = CONTEXT_CHUNKS // chunks search_docs returns: as many as Naive sends the LLM by default

export const LOOP_NODES = ['think', 'act', 'observe', 'judge'] as const
export type LoopNode = (typeof LOOP_NODES)[number]
export type RoundStepId = `i${1 | 2 | 3 | 4}-${LoopNode}`
const roundStepId = (iteration: number, node: LoopNode) => `i${iteration}-${node}` as RoundStepId

export const AGENTIC_STEP_IDS = [
  'embed',
  ...Array.from({ length: MAX_AGENT_ROUNDS }, (_, i) => LOOP_NODES.map((node) => roundStepId(i + 1, node))).flat(),
  'prompt',
  'generate',
  'triad',
] as const
export type AgenticStepId = 'embed' | RoundStepId | 'prompt' | 'generate' | 'triad'

// What the agent is told about each tool. The LLM picks from these by name.
export const TOOLS: readonly { name: ToolName; description: string }[] = [
  { name: 'search_docs', description: 'ค้นเอกสารของบริษัทด้วยคำค้น ได้ chunk ที่ใกล้ที่สุดกลับมา' },
  { name: 'lookup_product', description: 'เปิดตารางสินค้า ดูข้อมูลของรุ่นที่ระบุ' },
  { name: 'web_search', description: 'ค้นเว็บด้วยคำค้น ได้หน้าเว็บกลับมา' },
]

const INDEXING = 'Indexing'
const QUERY = 'Query'

const flow: FlowGraph = {
  note: 'Judge ตัดสินว่า context พอหรือยัง ถ้ายังไม่พอ agent วนกลับไป Think และเลือก tool เองอีกรอบ วนได้ไม่เกิน max iterations',
  nodes: [
    { id: 'embed', label: 'Vector index', group: INDEXING },
    { id: 'think', label: 'Think', group: QUERY },
    { id: 'act', label: 'Act', group: QUERY },
    { id: 'observe', label: 'Observe', group: QUERY },
    { id: 'judge', label: 'Judge', group: QUERY },
    { id: 'prompt', label: 'Prompt', group: QUERY },
    { id: 'generate', label: 'Generate', group: QUERY },
    triadNode(QUERY),
  ],
  edges: [
    { from: 'embed', to: 'act' },
    { from: 'think', to: 'act' },
    { from: 'act', to: 'observe' },
    { from: 'observe', to: 'judge' },
    { from: 'judge', to: 'think', label: 'ยังไม่พอ', back: true },
    { from: 'judge', to: 'prompt', label: 'พอแล้ว หรือครบรอบ' },
    { from: 'prompt', to: 'generate' },
    { from: 'generate', to: 'triad' },
  ],
}

const STORE_DIMS = 4

export const isIterations = (n: number) => Number.isInteger(n) && n >= ITERATIONS_RANGE.min && n <= ITERATIONS_RANGE.max

type ToolRun = {
  payload: Extract<StepPayload, { kind: 'tool-call' }>
  provenance: Step['provenance']
  durationMs: number
  passages: Passage[] // what the call adds to the context, in order
}

// Runs one tool call. A query without fixtures throws, as it does everywhere.
function callTool(call: ToolCall, data: Fixtures): ToolRun {
  switch (call.tool) {
    case 'search_docs': {
      const query = getQuery(data, call.query)
      const ranked = rankByScore(data.chunks[CHUNK_SIZE], (c) => cosine(query.vector, c.vector))
      return {
        provenance: 'live',
        durationMs: 3500,
        passages: ranked.slice(0, SEARCH_K).map((r) => passage(r.item)),
        payload: {
          kind: 'tool-call',
          tool: call.tool,
          input: query.text,
          result: {
            kind: 'ranking',
            metric: 'cosine similarity',
            basis: 'vectors',
            rows: ranked.map((r) => ({ id: r.item.id, docTitle: docTitle(data, r.item.docId), text: r.item.text, score: r.score, rank: r.rank })),
            cut: { k: SEARCH_K, param: 'top-k', to: 'context' },
          },
        },
      }
    }
    case 'lookup_product': {
      const rows = call.products.map((id) => {
        const row = data.products.get(id)
        if (!row) throw new Error(`no product ${id} in the product table`)
        return { id: `product:${id}`, product: id, span: row.span }
      })
      return {
        provenance: 'scripted',
        durationMs: 3000,
        passages: rows.map((r) => ({ id: r.id, docId: r.span.docId, start: r.span.start, end: r.span.end, text: r.span.quote, product: r.product })),
        payload: {
          kind: 'tool-call',
          tool: call.tool,
          input: call.products.join(', '),
          result: { kind: 'product-table', rows: rows.map((r) => ({ id: r.id, product: r.product, text: r.span.quote })) },
        },
      }
    }
    case 'web_search': {
      const query = getQuery(data, call.query)
      const pages = getSearchResults(data, call.query)
      return {
        provenance: 'scripted',
        durationMs: 3500,
        passages: pages.map((p) => ({ id: p.id, docId: p.id, start: 0, end: p.text.length, text: p.text })),
        payload: {
          kind: 'tool-call',
          tool: call.tool,
          input: query.text,
          result: {
            kind: 'web-search',
            query: query.text,
            split: false,
            pages: pages.map((p) => ({ id: p.id, title: p.title, site: p.site, paragraphs: getStrips(data, p.id).map((s) => ({ id: s.id, text: s.text })) })),
          },
        },
      }
    }
  }
}

function passage(c: Chunk): Passage {
  return { id: c.id, docId: c.docId, start: c.start, end: c.end, text: c.text }
}

function contextItem(data: Fixtures, p: Passage, round: number): ContextItem {
  const page = data.web.get(p.docId)
  if (p.product !== undefined) return { id: p.id, round, source: 'product', title: `${PRODUCT_TABLE}: ${p.product}`, text: p.text }
  return page
    ? { id: p.id, round, source: 'web', title: page.title, text: p.text }
    : { id: p.id, round, source: 'chunk', title: docTitle(data, p.docId), text: p.text }
}

function run(queryId: string, params: AgenticParams, data: Fixtures): Trace {
  if (!isIterations(params.maxIterations)) {
    throw new Error(`max iterations must be an integer from ${ITERATIONS_RANGE.min} to ${ITERATIONS_RANGE.max}, got ${params.maxIterations}`)
  }
  const query = getQuery(data, queryId) // throws for a query without a fixture
  const plan = data.plans.get(queryId as QueryId)
  if (!plan) throw new Error(`no agent plan for "${queryId}"; add one to src/data/source/agent.json`)
  const budget = params.maxIterations
  const chunks = data.chunks[CHUNK_SIZE]
  const sample = chunks[0]
  if (!sample) throw new Error('the corpus has no chunks')

  const steps: Step[] = [
    {
      id: 'embed',
      nodeId: 'embed',
      provenance: 'precomputed',
      durationMs: 2500,
      payload: {
        kind: 'vector-store',
        model: data.embeddingModel,
        dims: sample.vector.length,
        rows: chunks.map((c) => ({ id: c.id, docTitle: docTitle(data, c.docId), head: c.vector.slice(0, STORE_DIMS) })),
      },
    },
  ]
  const context: Passage[] = []
  const items: ContextItem[] = []
  const chars: number[] = []
  let llmCalls = 0
  // A plan holds only its last round judged enough, and a plan never judged enough plays every round, so cutting it to
  // the budget leaves rounds that each lead to the next, ending in an answer or in a spent budget.
  const rounds = plan.rounds.slice(0, budget)

  rounds.forEach((round, i) => {
    const iteration = i + 1
    const at = (calls: number): Round => ({ iteration, budget, llmCalls: calls })
    const step = (node: LoopNode, provenance: Step['provenance'], durationMs: number, payload: StepPayload): Step => ({
      id: roundStepId(iteration, node),
      nodeId: node,
      iteration,
      provenance,
      durationMs,
      payload,
    })
    const tool = callTool(round.call, data)

    llmCalls += 1 // the LLM writes its thought and its tool call
    steps.push(
      step('think', 'scripted', 4000, {
        kind: 'agent-think',
        round: at(llmCalls),
        thought: round.thought,
        tools: TOOLS,
        call: { tool: round.call.tool, input: tool.payload.input },
      }),
      step('act', tool.provenance, tool.durationMs, tool.payload),
    )

    const held = new Map(items.map((item) => [item.id, item]))
    const fresh = tool.passages.filter((p) => !held.has(p.id))
    context.push(...fresh)
    items.push(...fresh.map((p) => contextItem(data, p, iteration)))
    chars.push(context.reduce((n, p) => n + p.text.length, 0))
    steps.push(
      step('observe', 'live', 3000, {
        kind: 'context',
        round: at(llmCalls),
        items: [...items],
        repeated: tool.passages.flatMap((p) => {
          const item = held.get(p.id)
          return item ? [{ id: item.id, title: item.title, round: item.round }] : []
        }),
        chars: [...chars],
      }),
    )

    llmCalls += 1 // the LLM reads the context and judges it
    const next = round.judgment.enough ? 'answer' : iteration < budget ? 'loop' : 'budget-spent'
    steps.push(step('judge', 'scripted', 3500, { kind: 'agent-judge', round: at(llmCalls), text: round.judgment.text, next }))
  })

  const budgetSpent = rounds.at(-1)?.judgment.enough !== true
  llmCalls += 1 // the LLM writes the answer
  const answer = generate('agentic', queryId, context, data, llmCalls, budgetSpent)
  const prompt = buildPrompt(query.text, context, data)
  steps.push(
    { id: 'prompt', nodeId: 'prompt', provenance: 'live', durationMs: 3500, payload: prompt },
    {
      id: 'generate',
      nodeId: 'generate',
      provenance: 'scripted',
      durationMs: 1500 + answer.tokens.length * REVEAL_MS_PER_TOKEN,
      payload: { ...answer, baseline: { label: 'Naive', llmCalls: NAIVE_LLM_CALLS } },
    },
    triadStep(queryId, promptItems(prompt.parts), context, data, budgetSpent),
  )
  return { pipeline: 'agentic', queryId, steps }
}

export const DEFAULT_ITERATIONS = 3

export const agentic: Pipeline<AgenticParams> = {
  id: 'agentic',
  flow,
  defaultParams: { maxIterations: DEFAULT_ITERATIONS },
  run,
}
