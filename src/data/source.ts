import { fail, int, list, oneOf, record, str } from './parse'
import corpusJson from './source/corpus.json'
import questionsJson from './source/questions.json'
import type { Corpus, DocId, DocKind, Document, QueryId, Question, Span } from './types'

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

function byId<V extends { id: string }>(items: V[], path: string): ReadonlyMap<V['id'], V> {
  const map = new Map<V['id'], V>()
  for (const item of items) {
    if (map.has(item.id)) fail(path, `duplicate id ${item.id}`)
    map.set(item.id, item)
  }
  return map
}

export function parseCorpus(corpusRaw: unknown, questionsRaw: unknown): Corpus {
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
  return { documents, questions }
}

export const corpus: Corpus = parseCorpus(corpusJson, questionsJson)
