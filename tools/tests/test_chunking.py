import unicodedata

import pytest

from rag_tools.chunking import CHUNK_PARAMS, ChunkParams, chunk_spans
from rag_tools.corpus import load_documents, load_questions
from rag_tools.thai_tokens import CODE_PATTERN

DOCS = load_documents()


def check_spans(text: str, spans: list[tuple[int, int]], params: ChunkParams) -> None:
    covered = [False] * len(text)
    for i, (start, end) in enumerate(spans):
        assert 0 <= start < end <= len(text)
        assert not text[start].isspace() and not text[end - 1].isspace()
        # Never begin on a combining mark, never cut just before one: the cut is always at whitespace.
        assert start == 0 or text[start - 1].isspace()
        assert end == len(text) or text[end].isspace()
        assert unicodedata.category(text[start]) != "Mn"
        for m in CODE_PATTERN.finditer(text):
            assert not (m.start() < start < m.end()) and not (m.start() < end < m.end())
        if end - start > params.size:
            assert not any(ch.isspace() for ch in text[start:end]), "oversized only when unbreakable"
        if i > 0:
            prev_start, prev_end = spans[i - 1]
            assert prev_start < start <= prev_end + 1 or text[prev_end:start].isspace()
            assert end > prev_end
        for j in range(start, end):
            covered[j] = True
    assert all(covered[j] for j, ch in enumerate(text) if not ch.isspace())


@pytest.mark.parametrize("size", list(CHUNK_PARAMS))
def test_corpus_chunks_are_whole_words_and_cover_everything(size: str) -> None:
    params = CHUNK_PARAMS[size]
    for doc in DOCS:
        check_spans(doc.text, chunk_spans(doc.text, params), params)


def test_chunks_overlap() -> None:
    params = CHUNK_PARAMS["M"]
    shared = []
    for doc in DOCS:
        spans = chunk_spans(doc.text, params)
        shared += [a_end - b_start for (_, a_end), (b_start, _) in zip(spans, spans[1:])]
    assert shared and all(s > 0 for s in shared)
    assert sum(shared) / len(shared) == pytest.approx(params.overlap, rel=0.5)


def test_sizes_order() -> None:
    counts = {size: sum(len(chunk_spans(d.text, p)) for d in DOCS) for size, p in CHUNK_PARAMS.items()}
    assert counts["S"] > counts["M"] > counts["L"]
    assert 35 <= counts["M"] <= 50  # AGENTS.md: about 40 chunks at size M


def test_unbreakable_run_becomes_one_oversized_chunk() -> None:
    text = "สั้น " + "ก" * 50 + " ท้าย"
    params = ChunkParams(size=10, overlap=2)
    spans = chunk_spans(text, params)
    check_spans(text, spans, params)
    assert (5, 55) in spans


def test_codes_and_tone_marks_are_never_split() -> None:
    text = "ขึ้นรหัส E-42 แล้วเครื่องหยุด ให้กดฝาครอบเลเซอร์เบา ๆ ให้เด้งกลับ และตรวจรหัส E-24 ด้วย"
    for size in range(4, 40):
        params = ChunkParams(size=size, overlap=size // 4)
        check_spans(text, chunk_spans(text, params), params)


def test_every_gold_span_fits_inside_one_m_chunk() -> None:
    by_id = {d.id: d for d in DOCS}
    for q in load_questions(DOCS):
        for span in (*q.gold, *q.decoy):
            spans = chunk_spans(by_id[span.doc_id].text, CHUNK_PARAMS["M"])
            assert any(s <= span.start and span.end <= e for s, e in spans), (q.id, span.quote)
