import pytest

from rag_tools.corpus import GENERATED_KINDS, assert_bmp, load_answers, load_documents, load_generated_queries, load_questions
from rag_tools.evidence import locate

QUESTION_IDS = ["battery", "error-code", "not-in-corpus", "multi-hop", "themes"]


def test_corpus_size_and_kinds() -> None:
    docs = load_documents()
    assert 10 <= len(docs) <= 14
    kinds = {d.kind for d in docs}
    assert {"manual", "error-codes", "warranty", "suppliers", "ticket"} <= kinds


def test_offsets_are_safe_across_python_and_js() -> None:
    for doc in load_documents():
        assert_bmp(doc.id, doc.text)  # BMP only: Python code points == JS UTF-16 units
    with pytest.raises(ValueError):
        assert_bmp("emoji", "ok \U0001f600")


def test_questions_match_agents_table_and_spans_match_quotes() -> None:
    questions = load_questions(load_documents())  # raises if any span disagrees with its quote
    assert [q.id for q in questions] == QUESTION_IDS
    by_id = {q.id: q for q in questions}
    assert by_id["not-in-corpus"].gold == ()
    assert len({s.doc_id for s in by_id["multi-hop"].gold}) == 2
    assert "E-42" in by_id["error-code"].text and "E-24" not in by_id["error-code"].text
    assert all("E-42" in s.quote for s in by_id["error-code"].gold)
    assert all("E-24" in s.quote for s in by_id["error-code"].decoy)


def test_e42_lives_only_in_the_error_table_and_e24_also_in_the_faq() -> None:
    docs = load_documents()
    assert [d.id for d in docs if "E-42" in d.text] == ["error-codes"]
    assert [d.id for d in docs if "E-24" in d.text] == ["error-codes", "faq"]


def test_locate_requires_a_unique_quote() -> None:
    assert locate("abc abd", "abd") == 4
    with pytest.raises(ValueError):
        locate("ab ab", "ab")
    with pytest.raises(ValueError):
        locate("abc", "zzz")


def test_answers_end_in_one_fallback_and_cite_real_spans() -> None:
    docs = load_documents()
    questions = load_questions(docs)
    answers = load_answers(docs, questions)  # raises if a span disagrees with its quote
    for q in questions:
        mine = [a for a in answers if a.query_id == q.id]
        assert len(mine) >= 2
        assert mine[-1].fallback and not mine[-1].requires_evidence
        assert all(a.requires_evidence for a in mine[:-1])


def test_generated_queries_are_rewrites_and_agent_queries() -> None:
    queries = load_generated_queries(load_questions(load_documents()))
    assert {q.kind for q in queries} == set(GENERATED_KINDS)
    assert {q.source for q in queries if q.kind == "rewrite"} == set(QUESTION_IDS)  # one rewrite per question
    agent = {q.id: q for q in queries if q.kind == "agent"}
    assert agent["multi-hop/agent-2"].text == "วารีเซลล์ผลิตแบตเตอรี่ที่จังหวัดอะไร"
