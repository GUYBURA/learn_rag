// The generate stage shared by every pipeline: build the prompt from the context, then pick the scripted answer
// that the context can support. No LLM runs; the answer text is written by hand and labelled `scripted`.

import type { Chunk, Fixtures, PipelineId, QueryId, ScriptedAnswer, Span } from '../data/types'
import type { EvidenceCheck, PromptPart, StepPayload } from '../engine/types'

export const PROMPT_INSTRUCTION = 'ใช้ข้อมูลต่อไปนี้ตอบคำถาม'
// Chunks that reach the LLM by default, in every pipeline, so their answers compare on the same amount of text.
// Naive's top-k starts here; lessons.test.ts checks the question table at this value.
export const CONTEXT_CHUNKS = 2

// True when the chunks, read together, hold every character of the span. Neighbouring chunks of the same
// document can share a span between them, as the LLM reads them side by side.
export function inContext(span: Span, context: readonly Chunk[]): boolean {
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

export function chooseAnswer(answers: readonly ScriptedAnswer[], context: readonly Chunk[]): ScriptedAnswer {
  const chosen = answers.find((a) => a.requiresEvidence.every((s) => inContext(s, context)))
  if (!chosen) throw new Error(`no fallback among answers ${answers.map((a) => a.id).join(', ')}`)
  return chosen
}

export function docTitle(data: Fixtures, docId: string): string {
  const doc = data.documents.get(docId as Chunk['docId'])
  if (!doc) throw new Error(`unknown document ${docId}`)
  return doc.title
}

// The prompt as one string, the form an LLM API would receive. The scene draws the same parts with the same labels.
export function promptText(parts: readonly PromptPart[]): string {
  return parts
    .map((p) => (p.kind === 'instruction' ? p.text : p.kind === 'chunk' ? `[${p.number}] ${p.docTitle}\n${p.text}` : `คำถาม: ${p.text}`))
    .join('\n\n')
}

export function buildPrompt(question: string, context: readonly Chunk[], data: Fixtures): Extract<StepPayload, { kind: 'prompt' }> {
  const parts: PromptPart[] = [
    { kind: 'instruction', text: PROMPT_INSTRUCTION },
    ...context.map((c, i): PromptPart => ({ kind: 'chunk', id: c.id, number: i + 1, docTitle: docTitle(data, c.docId), text: c.text })),
    { kind: 'question', text: question },
  ]
  return { kind: 'prompt', parts, chars: promptText(parts).length }
}

export function generate(
  pipeline: PipelineId,
  queryId: string,
  context: readonly Chunk[],
  data: Fixtures,
  llmCalls: number,
): Extract<StepPayload, { kind: 'answer' }> {
  const id = queryId as QueryId
  const answers = data.answers.get(id)
  const question = data.questions.get(id)
  if (!answers || !question) throw new Error(`no scripted answers for "${queryId}"; add them to src/data/source/answers.json`)
  const answer = chooseAnswer(answers, context)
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
