// The generate stage shared by every pipeline: build the prompt from the context, then pick the scripted answer
// that the context can support. No LLM runs; the answer text is written by hand and labelled `scripted`.

import type { Chunk, Fixtures, PipelineId, QueryId, ScriptedAnswer, Span } from '../data/types'
import type { EvidenceCheck, PromptPart, StepPayload } from '../engine/types'

// What a prompt is built from: a chunk, one of CRAG's strips of a chunk or of a web page, a whole web page, or a row
// of the product table (`product` set). Offsets are into the document or page `docId`, so evidence is checked the
// same way for all of them.
export type Passage = Pick<Chunk, 'docId' | 'start' | 'end' | 'text'> & { id: string; product?: string }

export const PROMPT_INSTRUCTION = 'ใช้ข้อมูลต่อไปนี้ตอบคำถาม'
export const PRODUCT_TABLE = 'ตารางสินค้า'
// Chunks that reach the LLM by default, in every pipeline, so their answers compare on the same amount of text.
// Naive's top-k starts here; lessons.test.ts checks the question table at this value.
export const CONTEXT_CHUNKS = 2

// True when the passages, read together, hold every character of the span. Neighbouring passages of the same
// document can share a span between them, as the LLM reads them side by side.
export function inContext(span: Span, context: readonly Passage[]): boolean {
  const pieces = context
    .filter((c) => c.docId === span.docId)
    .map((c) => [c.start, c.end] as const)
    .sort((a, b) => a[0] - b[0])
  let covered = span.start
  for (const [start, end] of pieces) {
    if (start > covered) break
    covered = Math.max(covered, end)
    if (covered >= span.end) return true
  }
  return covered >= span.end
}

// The first answer the context supports. An agent that stopped with its rounds spent (`budgetSpent`) gives one of the
// answers written for that case when it can; no one else ever gives those.
export function chooseAnswer(answers: readonly ScriptedAnswer[], context: readonly Passage[], budgetSpent = false): ScriptedAnswer {
  const supported = (a: ScriptedAnswer) => a.requiresEvidence.every((s) => inContext(s, context))
  const chosen = (budgetSpent ? answers.find((a) => a.budgetSpent && supported(a)) : undefined) ?? answers.find((a) => !a.budgetSpent && supported(a))
  if (!chosen) throw new Error(`no fallback among answers ${answers.map((a) => a.id).join(', ')}`)
  return chosen
}

// The title of a document, or of a web page that CRAG's web search returned.
export function docTitle(data: Fixtures, docId: string): string {
  const doc = data.documents.get(docId as Chunk['docId']) ?? data.web.get(docId as Chunk['docId'])
  if (!doc) throw new Error(`unknown document ${docId}`)
  return doc.title
}

// The prompt as one string, the form an LLM API would receive. The scene draws the same parts with the same labels.
export function promptText(parts: readonly PromptPart[]): string {
  const text = (p: PromptPart) => {
    switch (p.kind) {
      case 'instruction':
        return p.text
      case 'chunk':
        return `[${p.number}] ${p.docTitle}\n${p.text}`
      case 'web':
        return `[${p.number}] ${p.title} (${p.site})\n${p.text}`
      case 'product':
        return `[${p.number}] ${PRODUCT_TABLE}: ${p.product}\n${p.text}`
      case 'report':
        return `[${p.number}] ${p.title}\n${p.text}`
      case 'relation':
        return `[${p.number}] ${p.source} → ${p.target}: ${p.label}`
      case 'question':
        return `คำถาม: ${p.text}`
    }
  }
  return parts.map(text).join('\n\n')
}

export function buildPrompt(
  question: string,
  context: readonly Passage[],
  data: Fixtures,
  unit: 'chunk' | 'strip' = 'chunk',
): Extract<StepPayload, { kind: 'prompt' }> {
  const part = (c: Passage, i: number): PromptPart => {
    const page = data.web.get(c.docId)
    if (c.product !== undefined) return { kind: 'product', id: c.id, number: i + 1, product: c.product, text: c.text }
    return page
      ? { kind: 'web', id: c.id, number: i + 1, title: page.title, site: page.site, text: c.text }
      : { kind: 'chunk', id: c.id, number: i + 1, docTitle: docTitle(data, c.docId), text: c.text }
  }
  const parts: PromptPart[] = [{ kind: 'instruction', text: PROMPT_INSTRUCTION }, ...context.map(part), { kind: 'question', text: question }]
  return { kind: 'prompt', parts, chars: promptText(parts).length, ...(unit === 'strip' && { unit }) }
}

export function generate(
  pipeline: PipelineId,
  queryId: string,
  context: readonly Passage[],
  data: Fixtures,
  llmCalls: number,
  budgetSpent = false,
): Extract<StepPayload, { kind: 'answer' }> {
  const id = queryId as QueryId
  const answers = data.answers.get(id)
  const question = data.questions.get(id)
  if (!answers || !question) throw new Error(`no scripted answers for "${queryId}"; add them to src/data/source/answers.json`)
  const answer = chooseAnswer(answers, context, budgetSpent)
  const tokens = data.answerTokens.get(answer.id)
  if (!tokens) throw new Error(`no display tokens for answer ${answer.id}; run build-fixtures`)
  const check = (s: Span): EvidenceCheck => ({ docTitle: docTitle(data, s.docId), quote: s.quote, inContext: inContext(s, context) })
  return {
    kind: 'answer',
    tokens,
    verdict: answer.verdict,
    note: answer.notes[pipeline] ?? answer.note,
    basis: answer.requiresEvidence.map(check),
    gold: question.gold.map(check),
    llmCalls,
  }
}
