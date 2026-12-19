// The RAG Triad step, appended after generate in every pipeline: the judge's scores of what the LLM read and what it
// wrote. Its id is `triad`, not `evaluate`: Corrective already has an `evaluate` step, CRAG's evaluator.

import { getAnswerScore, getClaims, getContextScore } from '../data/fixtures'
import type { Fixtures, QueryId } from '../data/types'
import type { FlowNode, PromptPart, Step } from '../engine/types'
import { bestSupport, TRIAD_THRESHOLDS } from '../retrieval/triad'
import { chooseAnswer, inContext, PRODUCT_TABLE, type Passage } from './generate'

export const TRIAD_STEP_ID = 'triad'
export const TRIAD_MS = 7500 // three legs, one after another
export const triadNode = (group: string): FlowNode => ({ id: TRIAD_STEP_ID, label: 'RAG Triad', group })

export type JudgedItem = { id: string; title: string; text: string }

// What the LLM read, from the prompt it was sent.
export function promptItems(parts: readonly PromptPart[]): JudgedItem[] {
  return parts.flatMap((p): JudgedItem[] => {
    switch (p.kind) {
      case 'instruction':
      case 'question':
        return []
      case 'chunk':
        return [{ id: p.id, title: p.docTitle, text: p.text }]
      case 'web':
      case 'report':
        return [{ id: p.id, title: p.title, text: p.text }]
      case 'product':
        return [{ id: p.id, title: `${PRODUCT_TABLE}: ${p.product}`, text: p.text }]
      case 'relation':
        return [{ id: p.id, title: `${p.source} → ${p.target}`, text: p.label }]
    }
  })
}

// items: what the LLM read. context: the passages generate chose its answer from, for the same choice and for the
// evidence check.
export function triadStep(queryId: string, items: readonly JudgedItem[], context: readonly Passage[], data: Fixtures, budgetSpent = false): Step {
  const answers = data.answers.get(queryId as QueryId) ?? []
  const question = data.questions.get(queryId as QueryId)
  if (!question) throw new Error(`no question ${queryId}`)
  const answer = chooseAnswer(answers, context, budgetSpent)
  const scored = items.map((item) => ({ ...item, score: getContextScore(data, queryId, item.id) }))
  const byId = new Map(scored.map((s) => [s.id, s]))
  const spans = answers.find((a) => a.verdict === 'correct' && a.requiresEvidence.length > 0)?.requiresEvidence ?? []
  return {
    id: TRIAD_STEP_ID,
    nodeId: TRIAD_STEP_ID,
    provenance: 'live',
    durationMs: TRIAD_MS,
    payload: {
      kind: 'triad',
      judge: data.rerankerModel,
      thresholds: TRIAD_THRESHOLDS,
      question: question.text,
      answer: answer.text,
      context: scored,
      claims: getClaims(data, answer.id).map((c) => {
        const best = bestSupport(
          c.scores,
          scored.map((s) => s.id),
        )
        const item = best && byId.get(best.item)
        return { text: c.text, best: item && best ? { ...item, score: best.score } : null }
      }),
      answerScore: getAnswerScore(data, answer.id),
      evidence: { found: spans.filter((s) => inContext(s, context)).length, total: spans.length },
    },
  }
}
