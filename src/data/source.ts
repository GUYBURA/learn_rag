import { fail, int, list, oneOf, record, str, strings } from './parse'
import agentJson from './source/agent.json'
import answersJson from './source/answers.json'
import corpusJson from './source/corpus.json'
import graphJson from './source/graph.json'
import queriesJson from './source/queries.json'
import questionsJson from './source/questions.json'
import webJson from './source/web.json'
import {
  ENTITY_TYPES,
  MAX_AGENT_ROUNDS,
  PIPELINE_IDS,
  TOOL_NAMES,
  VERDICTS,
  type AgentPlan,
  type AgentRound,
  type CommunityReport,
  type Corpus,
  type DocId,
  type DocKind,
  type Document,
  type Entity,
  type EntityId,
  type GeneratedQuery,
  type GraphSource,
  type PartialAnswer,
  type Relation,
  type ReportId,
  type PipelineId,
  type ProductRow,
  type QueryId,
  type Question,
  type ScriptedAnswer,
  type Span,
  type ToolCall,
  type WebPage,
} from './types'

const DOC_KINDS: readonly DocKind[] = ['manual', 'error-codes', 'warranty', 'products', 'suppliers', 'service', 'app', 'faq', 'ticket']

function assertBmp(text: string, path: string): void {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdfff) fail(path, `character outside the BMP at offset ${i}`)
  }
}

function parseDocument(raw: unknown, path: string): Document {
  const r = record(raw, path)
  const text = str(r.text, `${path}.text`)
  assertBmp(text, `${path}.text`)
  return {
    id: str(r.id, `${path}.id`) as DocId,
    title: str(r.title, `${path}.title`),
    kind: oneOf(r.kind, DOC_KINDS, `${path}.kind`),
    text,
  }
}

function parseWebPage(raw: unknown, path: string): WebPage {
  const r = record(raw, path)
  const text = str(r.text, `${path}.text`)
  assertBmp(text, `${path}.text`)
  const site = str(r.site, `${path}.site`)
  if (!site.endsWith('.example')) fail(`${path}.site`, 'sites are fictional and use the reserved .example domain')
  return { id: str(r.id, `${path}.id`) as DocId, title: str(r.title, `${path}.title`), site, text }
}

function parseGenerated(raw: unknown, path: string, questions: ReadonlyMap<QueryId, Question>): GeneratedQuery {
  const r = record(raw, path)
  const id = str(r.id, `${path}.id`) as QueryId
  const from = str(r.from, `${path}.from`) as QueryId
  if (!questions.has(from)) fail(`${path}.from`, `unknown question ${from}`)
  if (questions.has(id)) fail(`${path}.id`, `${id} is a question id`)
  return { id, from, kind: oneOf(r.kind, ['rewrite', 'agent'] as const, `${path}.kind`), text: str(r.text, `${path}.text`) }
}

function parseSpan(raw: unknown, path: string, documents: ReadonlyMap<DocId, { text: string }>): Span {
  const r = record(raw, path)
  const docId = str(r.docId, `${path}.docId`) as DocId
  const doc = documents.get(docId) ?? fail(path, `unknown docId ${docId}`)
  const span = { docId, start: int(r.start, `${path}.start`), end: int(r.end, `${path}.end`), quote: str(r.quote, `${path}.quote`) }
  if (doc.text.slice(span.start, span.end) !== span.quote) {
    fail(path, 'offsets do not match the quote; run `uv run --project tools locate-evidence`')
  }
  return span
}

function parseQuestion(raw: unknown, path: string, documents: ReadonlyMap<DocId, Document>): Question {
  const r = record(raw, path)
  const spans = (key: string) =>
    r[key] === undefined ? [] : list(r[key], `${path}.${key}`).map((s, i) => parseSpan(s, `${path}.${key}[${i}]`, documents))
  return { id: str(r.id, `${path}.id`) as QueryId, text: str(r.text, `${path}.text`), gold: spans('gold'), decoy: spans('decoy') }
}

function parseNotes(raw: unknown, path: string): Partial<Record<PipelineId, string>> {
  if (raw === undefined) return {}
  const r = record(raw, path)
  for (const key of Object.keys(r)) oneOf(key, PIPELINE_IDS, `${path} key`)
  return Object.fromEntries(Object.entries(r).map(([key, note]) => [key, str(note, `${path}.${key}`)]))
}

function parseAnswer(raw: unknown, path: string, documents: ReadonlyMap<DocId, { text: string }>): ScriptedAnswer & { fallback: boolean } {
  const r = record(raw, path)
  const flag = (key: string) => (r[key] === undefined ? false : r[key] === true || fail(`${path}.${key}`, 'expected true'))
  const fallback = flag('fallback')
  const requiresEvidence = list(r.requiresEvidence, `${path}.requiresEvidence`).map((s, i) =>
    parseSpan(s, `${path}.requiresEvidence[${i}]`, documents),
  )
  if (fallback !== (requiresEvidence.length === 0)) fail(path, 'the fallback, and only the fallback, has no evidence')
  return {
    id: str(r.id, `${path}.id`),
    queryId: str(r.queryId, `${path}.queryId`) as QueryId,
    verdict: oneOf(r.verdict, VERDICTS, `${path}.verdict`),
    text: str(r.text, `${path}.text`),
    note: str(r.note, `${path}.note`),
    notes: parseNotes(r.notes, `${path}.notes`),
    requiresEvidence,
    budgetSpent: flag('budgetSpent'),
    fallback,
  }
}

function groupAnswers(
  raw: unknown,
  questions: ReadonlyMap<QueryId, Question>,
  documents: ReadonlyMap<DocId, { text: string }>,
): ReadonlyMap<QueryId, readonly ScriptedAnswer[]> {
  const all = list(record(raw, 'answers').answers, 'answers.answers').map((a, i) => parseAnswer(a, `answers.answers[${i}]`, documents))
  byId(all, 'answers.answers')
  const grouped = new Map<QueryId, ScriptedAnswer[]>()
  for (const { fallback: _, ...answer } of all) {
    if (!questions.has(answer.queryId)) fail(`answers.${answer.id}`, `unknown queryId ${answer.queryId}`)
    grouped.set(answer.queryId, [...(grouped.get(answer.queryId) ?? []), answer])
  }
  for (const id of questions.keys()) {
    const mine = all.filter((a) => a.queryId === id)
    if (mine.length === 0 || !mine.at(-1)?.fallback || mine.slice(0, -1).some((a) => a.fallback)) {
      fail(`answers.${id}`, 'each question needs its answers to end in exactly one fallback')
    }
  }
  return grouped
}

type Known = {
  questions: ReadonlyMap<QueryId, Question>
  generated: ReadonlyMap<QueryId, GeneratedQuery>
  searches: ReadonlyMap<QueryId, readonly DocId[]>
  products: ReadonlyMap<string, ProductRow>
}

// A tool call of the plan for `queryId`. A search runs the question itself or a query the agent wrote for it; a web
// search needs scripted results.
function parseCall(raw: unknown, path: string, queryId: QueryId, known: Known): ToolCall {
  const r = record(raw, path)
  const tool = oneOf(r.tool, TOOL_NAMES, `${path}.tool`)
  if (tool === 'lookup_product') {
    const products = strings(r.products, `${path}.products`)
    if (products.length === 0) fail(`${path}.products`, 'expected at least one product')
    for (const id of products) if (!known.products.has(id)) fail(`${path}.products`, `unknown product ${id}`)
    return { tool, products }
  }
  const query = str(r.query, `${path}.query`) as QueryId
  if (tool === 'web_search') {
    if (!known.searches.has(query) || known.generated.get(query)?.from !== queryId) fail(`${path}.query`, `no web results for ${query} of ${queryId}`)
    return { tool, query }
  }
  const own = query === queryId || (known.generated.get(query)?.from === queryId && known.generated.get(query)?.kind === 'agent')
  if (!own) fail(`${path}.query`, `${query} is neither ${queryId} nor an agent query registered for it`)
  return { tool, query }
}

function parsePlan(raw: unknown, path: string, known: Known): AgentPlan {
  const r = record(raw, path)
  const queryId = str(r.queryId, `${path}.queryId`) as QueryId
  if (!known.questions.has(queryId)) fail(`${path}.queryId`, `unknown question ${queryId}`)
  const rounds = list(r.rounds, `${path}.rounds`).map((raw, i): AgentRound => {
    const p = `${path}.rounds[${i}]`
    const round = record(raw, p)
    const judgment = record(round.judgment, `${p}.judgment`)
    const enough = judgment.enough
    if (typeof enough !== 'boolean') fail(`${p}.judgment.enough`, 'expected a boolean')
    return {
      thought: str(round.thought, `${p}.thought`),
      call: parseCall(round.call, `${p}.call`, queryId, known),
      judgment: { enough, text: str(judgment.text, `${p}.judgment.text`) },
    }
  })
  const last = rounds.length - 1
  if (rounds.length === 0 || rounds.length > MAX_AGENT_ROUNDS) fail(`${path}.rounds`, `expected 1 to ${MAX_AGENT_ROUNDS} rounds`)
  if (rounds.some((round, i) => round.judgment.enough && i < last)) fail(`${path}.rounds`, 'only the last round may be judged enough')
  if (!rounds[last]?.judgment.enough && rounds.length < MAX_AGENT_ROUNDS) {
    fail(`${path}.rounds`, `a plan never judged enough must play all ${MAX_AGENT_ROUNDS} rounds`)
  }
  return { queryId, rounds }
}

function byId<V extends { id: string }>(items: V[], path: string): ReadonlyMap<V['id'], V> {
  const map = new Map<V['id'], V>()
  for (const item of items) {
    if (map.has(item.id)) fail(path, `duplicate id ${item.id}`)
    map.set(item.id, item)
  }
  return map
}

const NO_WEB = { pages: [], searches: [] }
const NO_QUERIES = { queries: [] }
const NO_AGENT = { products: [], plans: [] }

export function parseCorpus(
  corpusRaw: unknown,
  questionsRaw: unknown,
  answersRaw: unknown,
  webRaw: unknown = NO_WEB,
  queriesRaw: unknown = NO_QUERIES,
  agentRaw: unknown = NO_AGENT,
): Corpus {
  const docs = list(record(corpusRaw, 'corpus').documents, 'corpus.documents')
  const documents = byId(
    docs.map((d, i) => parseDocument(d, `corpus.documents[${i}]`)),
    'corpus.documents',
  )
  const qs = list(record(questionsRaw, 'questions').questions, 'questions.questions')
  const questions = byId(
    qs.map((q, i) => parseQuestion(q, `questions.questions[${i}]`, documents)),
    'questions.questions',
  )
  const webR = record(webRaw, 'web')
  const web = byId(
    list(webR.pages, 'web.pages').map((p, i) => parseWebPage(p, `web.pages[${i}]`)),
    'web.pages',
  )
  for (const id of web.keys()) if (documents.has(id)) fail('web.pages', `${id} is a document id`)
  const generated = byId(
    list(record(queriesRaw, 'queries').queries, 'queries.queries').map((q, i) => parseGenerated(q, `queries.queries[${i}]`, questions)),
    'queries.queries',
  )
  const searches = new Map<QueryId, readonly DocId[]>()
  list(webR.searches, 'web.searches').forEach((raw, i) => {
    const path = `web.searches[${i}]`
    const s = record(raw, path)
    const query = str(s.query, `${path}.query`) as QueryId
    if (!generated.has(query)) fail(`${path}.query`, `unknown generated query ${query}`)
    const results = strings(s.results, `${path}.results`) as DocId[]
    for (const id of results) if (!web.has(id)) fail(`${path}.results`, `unknown web page ${id}`)
    searches.set(query, results)
  })
  // Answer evidence may quote a document or, for an answer written from a web search, a web page.
  const quotable = new Map<DocId, { text: string }>([...documents, ...web])
  const agent = record(agentRaw, 'agent')
  const products = byId(
    list(agent.products, 'agent.products').map((raw, i) => {
      const r = record(raw, `agent.products[${i}]`)
      return { id: str(r.id, `agent.products[${i}].id`), span: parseSpan(r.row, `agent.products[${i}].row`, documents) }
    }),
    'agent.products',
  )
  const known = { questions, generated, searches, products }
  const plans = new Map<QueryId, AgentPlan>()
  list(agent.plans, 'agent.plans').forEach((raw, i) => {
    const plan = parsePlan(raw, `agent.plans[${i}]`, known)
    if (plans.has(plan.queryId)) fail('agent.plans', `two plans for ${plan.queryId}`)
    plans.set(plan.queryId, plan)
  })
  return { documents, questions, answers: groupAnswers(answersRaw, questions, quotable), web, generated, searches, products, plans }
}

export const corpus: Corpus = parseCorpus(corpusJson, questionsJson, answersJson, webJson, queriesJson, agentJson)

export function parseGraphSource(raw: unknown, { documents, questions }: Corpus): GraphSource {
  const r = record(raw, 'graph')
  const entities = byId(
    list(r.entities, 'graph.entities').map((raw, i): Entity => {
      const path = `graph.entities[${i}]`
      const e = record(raw, path)
      return {
        id: str(e.id, `${path}.id`) as EntityId,
        name: str(e.name, `${path}.name`),
        type: oneOf(e.type, ENTITY_TYPES, `${path}.type`),
        aliases: strings(e.aliases, `${path}.aliases`),
      }
    }),
    'graph.entities',
  )
  const entity = (value: unknown, path: string) => {
    const id = str(value, path) as EntityId
    if (!entities.has(id)) fail(path, `unknown entity ${id}`)
    return id
  }
  const relations = list(r.relations, 'graph.relations').map((raw, i): Relation => {
    const path = `graph.relations[${i}]`
    const rel = record(raw, path)
    return {
      source: entity(rel.source, `${path}.source`),
      target: entity(rel.target, `${path}.target`),
      label: str(rel.label, `${path}.label`),
      evidence: parseSpan(rel.evidence, `${path}.evidence`, documents),
    }
  })
  const reports = byId(
    list(r.reports, 'graph.reports').map((raw, i): CommunityReport => {
      const path = `graph.reports[${i}]`
      const rep = record(raw, path)
      return {
        id: str(rep.id, `${path}.id`) as ReportId,
        members: list(rep.members, `${path}.members`).map((m, j) => entity(m, `${path}.members[${j}]`)),
        title: str(rep.title, `${path}.title`),
        text: str(rep.text, `${path}.text`),
      }
    }),
    'graph.reports',
  )
  const seen = new Set<string>()
  const partials = (r.partials === undefined ? [] : list(r.partials, 'graph.partials')).map((raw, i): PartialAnswer => {
    const path = `graph.partials[${i}]`
    const p = record(raw, path)
    const queryId = str(p.queryId, `${path}.queryId`) as QueryId
    const reportId = str(p.reportId, `${path}.reportId`) as ReportId
    if (!questions.has(queryId)) fail(`${path}.queryId`, `unknown question ${queryId}`)
    if (!reports.has(reportId)) fail(`${path}.reportId`, `unknown report ${reportId}`)
    if (seen.has(`${queryId}/${reportId}`)) fail(path, `two partial answers for ${queryId} and ${reportId}`)
    seen.add(`${queryId}/${reportId}`)
    return {
      queryId,
      reportId,
      text: str(p.text, `${path}.text`),
      requiresEvidence: list(p.requiresEvidence, `${path}.requiresEvidence`).map((s, j) => parseSpan(s, `${path}.requiresEvidence[${j}]`, documents)),
    }
  })
  return { entities, relations, reports, partials }
}

export const graphSource: GraphSource = parseGraphSource(graphJson, corpus)
