"""Checks the committed src/data/generated/fixtures.json against the source and the tools, without loading models."""

import json
import math

import pytest

from rag_tools.build import OUTPUT
from rag_tools.chunking import CHUNK_PARAMS, chunk_spans
from rag_tools.corpus import load_answers, load_claims, load_documents, load_generated_queries, load_questions, load_web
from rag_tools.graph import load_graph
from rag_tools.models import EMBEDDING_MODEL, RERANKER_MODEL
from rag_tools.strips import strip_spans
from rag_tools.thai_tokens import display_tokens, tokenize
from rag_tools.triad import context_items, load_products


@pytest.fixture(scope="module")
def data() -> dict:
    return json.loads(OUTPUT.read_text(encoding="utf-8"))


def test_manifest_names_the_models(data: dict) -> None:
    assert data["manifest"]["embeddingModel"] == EMBEDDING_MODEL
    assert data["manifest"]["rerankerModel"] == RERANKER_MODEL


def test_chunks_are_up_to_date_with_the_source(data: dict) -> None:
    docs = load_documents()
    for size, params in CHUNK_PARAMS.items():
        expected = [(d.id, s, e) for d in docs for s, e in chunk_spans(d.text, params)]
        assert [(c["docId"], c["start"], c["end"]) for c in data["chunks"][size]] == expected
        for c in data["chunks"][size]:
            assert c["tokens"] == tokenize(c["text"])


def test_vectors_are_normalized(data: dict) -> None:
    vectors = [c["vector"] for rows in data["chunks"].values() for c in rows]
    vectors += [q["vector"] for q in data["queries"].values()]
    for v in vectors:
        assert len(v) == 384
        assert math.isclose(math.sqrt(sum(x * x for x in v)), 1.0, abs_tol=1e-4)


def test_every_question_has_a_query_fixture_and_rerank_row(data: dict) -> None:
    questions = load_questions(load_documents())
    m_ids = {c["id"] for c in data["chunks"]["M"]}
    for q in questions:
        assert data["queries"][q.id]["text"] == q.text
        assert set(data["rerank"][q.id]) == m_ids
        assert all(0.0 <= s <= 1.0 for s in data["rerank"][q.id].values())


def test_every_scripted_answer_has_up_to_date_display_tokens(data: dict) -> None:
    docs = load_documents()
    answers = load_answers(docs, load_questions(docs))
    assert set(data["answerTokens"]) == {a.id for a in answers}
    for a in answers:
        assert data["answerTokens"][a.id] == display_tokens(a.text)


def test_generated_queries_have_query_fixtures(data: dict) -> None:
    questions = load_questions(load_documents())
    for g in load_generated_queries(questions):
        assert data["queries"][g.id]["text"] == g.text
        assert data["queries"][g.id]["tokens"] == tokenize(g.text)
    assert {g.source for g in load_generated_queries(questions)} == {q.id for q in questions}


def test_strips_are_up_to_date_for_every_m_chunk_and_web_page(data: dict) -> None:
    docs = load_documents()
    pages, _ = load_web(docs)
    texts = {d.id: d.text for d in docs}
    expected = {c["id"]: [list(s) for s in strip_spans(texts[c["docId"]], c["start"], c["end"])] for c in data["chunks"]["M"]}
    expected |= {p.id: [list(s) for s in strip_spans(p.text, 0, len(p.text))] for p in pages}
    assert data["strips"] == expected


def test_every_question_has_an_evaluator_score_for_every_strip(data: dict) -> None:
    ids = {f"{source}/{i}" for source, spans in data["strips"].items() for i in range(len(spans))}
    for q in load_questions(load_documents()):
        assert set(data["stripScores"][q.id]) == ids
        assert all(0.0 <= s <= 1.0 for s in data["stripScores"][q.id].values())


def test_triad_scores_every_context_item_for_every_question_claim_and_answer(data: dict) -> None:
    docs = load_documents()
    pages, _ = load_web(docs)
    texts = {c["id"]: d.text for d in docs for c in data["chunks"]["M"] if c["docId"] == d.id} | {p.id: p.text for p in pages}
    items = context_items(data["chunks"], data["strips"], texts, pages, load_products(docs), load_graph(docs))
    triad = data["triad"]
    assert triad["items"] == list(items)
    questions = load_questions(docs)
    answers = load_answers(docs, questions)
    claims = load_claims(answers)
    assert set(triad["context"]) == {q.id for q in questions}
    assert all(len(row) == len(items) for row in triad["context"].values())
    assert set(triad["answers"]) == set(triad["claims"]) == {a.id for a in answers}
    for a in answers:
        assert len(triad["claims"][a.id]) == len(claims[a.id])
        assert all(len(row) == len(items) for row in triad["claims"][a.id])


def test_triad_judge_agrees_with_the_other_reranker_scores(data: dict) -> None:
    """One judge: where the Triad scores a pair another scene already shows, the number is the same."""
    triad = data["triad"]
    for qid, row in triad["context"].items():
        scores = dict(zip(triad["items"], row, strict=True))
        shown = data["rerank"][qid] | data["stripScores"][qid] | data["graph"]["reportScores"][qid]
        assert {k: scores[k] for k in shown} == shown
