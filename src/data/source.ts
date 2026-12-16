import { fail, int, list, oneOf, record, str } from './parse'
import answersJson from './source/answers.json'
import corpusJson from './source/corpus.json'
import questionsJson from './source/questions.json'
import { PIPELINE_IDS, VERDICTS, type Corpus, type PipelineId, type DocId, type DocKind, type Document, type QueryId, type Question, type ScriptedAnswer, type Span } from './types'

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

function parseSpan(raw: unknown, path: string, documents: ReadonlyMap<DocId, Document>): Span {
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

function parseAnswer(raw: unknown, path: string, documents: ReadonlyMap<DocId, Document>): ScriptedAnswer & { fallback: boolean } {
  const r = record(raw, path)
  const fallback = r.fallback === undefined ? false : r.fallback === true || fail(`${path}.fallback`, 'expected true')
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
    fallback,
  }
}

function groupAnswers(
  raw: unknown,
  questions: ReadonlyMap<QueryId, Question>,
  documents: ReadonlyMap<DocId, Document>,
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

function byId<V extends { id: string }>(items: V[], path: string): ReadonlyMap<V['id'], V> {
  const map = new Map<V['id'], V>()
  for (const item of items) {
    if (map.has(item.id)) fail(path, `duplicate id ${item.id}`)
    map.set(item.id, item)
  }
  return map
}

export function parseCorpus(corpusRaw: unknown, questionsRaw: unknown, answersRaw: unknown): Corpus {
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
  return { documents, questions, answers: groupAnswers(answersRaw, questions, documents) }
}

export const corpus: Corpus = parseCorpus(corpusJson, questionsJson, answersJson)
