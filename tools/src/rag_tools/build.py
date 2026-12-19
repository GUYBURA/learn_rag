"""build-fixtures: regenerate src/data/generated/ from src/data/source/ and the site's Thai copy.

Everything on screen marked `precomputed` comes from here: chunk spans, BM25 tokens, embeddings, PCA positions,
reranker scores, and CRAG's knowledge strips with their evaluator scores. Generated queries (data/source/
queries.json) get the same fixtures as questions. It also segments the scripted answers into words for the typing reveal, because the browser
never segments Thai, and lists the words of every Thai run the site shows (thai-words.json) so lines wrap only
between words. The output is deterministic, so a rebuild without source changes yields identical bytes.
"""

import json
import sys
from importlib.metadata import version
from pathlib import Path

import numpy as np

from rag_tools.chunking import CHUNK_PARAMS, chunk_spans
from rag_tools.corpus import (
    GENERATED_DIR,
    GENERATED_KINDS,
    Answer,
    Document,
    GeneratedQuery,
    Question,
    WebPage,
    load_answers,
    load_claims,
    load_documents,
    load_generated_queries,
    load_questions,
    load_web,
)
from rag_tools.graph import RESOLUTIONS, GraphSource, index_graph, load_graph
from rag_tools.models import EMBEDDING_MODEL, EMBEDDING_REVISION, RERANKER_MODEL, RERANKER_REVISION, Embedder, Reranker
from rag_tools.projection import Pca2d, fit_pca_2d
from rag_tools.strips import MIN_CHARS, strip_spans
from rag_tools.thai_lines import OUTPUT as THAI_WORDS_OUTPUT
from rag_tools.thai_lines import build_line_words, site_texts
from rag_tools.thai_tokens import display_tokens, tokenize
from rag_tools.triad import build_triad, context_items, load_products

OUTPUT = GENERATED_DIR / "fixtures.json"
VECTOR_DECIMALS = 6
SCORE_DECIMALS = 6
XY_DECIMALS = 4


def _round(values: np.ndarray, decimals: int) -> list[float]:
    return [round(float(v), decimals) for v in values]


def build_chunks(docs: list[Document], embedder: Embedder) -> tuple[dict[str, list[dict]], dict[str, Pca2d]]:
    chunks: dict[str, list[dict]] = {}
    projections: dict[str, Pca2d] = {}
    for size, params in CHUNK_PARAMS.items():
        rows = [
            {"id": f"{size}:{doc.id}:{i}", "docId": doc.id, "index": i, "start": s, "end": e, "text": doc.text[s:e]}
            for doc in docs
            for i, (s, e) in enumerate(chunk_spans(doc.text, params))
        ]
        vectors = embedder.passages([r["text"] for r in rows])
        pca = fit_pca_2d(vectors)
        for row, vector, xy in zip(rows, vectors, pca.project(vectors), strict=True):
            row["tokens"] = tokenize(row["text"])
            row["xy"] = _round(xy, XY_DECIMALS)
            row["vector"] = _round(vector, VECTOR_DECIMALS)
        chunks[size] = rows
        projections[size] = pca
    return chunks, projections


def build_queries(
    queries: list[Question] | list[GeneratedQuery], embedder: Embedder, projections: dict[str, Pca2d]
) -> dict[str, dict]:
    vectors = embedder.queries([q.text for q in queries])
    return {
        q.id: {
            "text": q.text,
            "tokens": tokenize(q.text),
            "xy": {size: _round(pca.project(vector[None, :])[0], XY_DECIMALS) for size, pca in projections.items()},
            "vector": _round(vector, VECTOR_DECIMALS),
        }
        for q, vector in zip(queries, vectors, strict=True)
    }


def build_rerank(questions: list[Question], chunks: list[dict], reranker: Reranker) -> dict[str, dict[str, float]]:
    texts = [c["text"] for c in chunks]
    return {
        q.id: {c["id"]: round(s, SCORE_DECIMALS) for c, s in zip(chunks, reranker.scores(q.text, texts), strict=True)}
        for q in questions
    }


def build_strips(docs: list[Document], chunks: list[dict], pages: list[WebPage]) -> dict[str, list[list[int]]]:
    """CRAG's knowledge strips of every M chunk and every web page, as offsets into its document or page."""
    texts = {d.id: d.text for d in docs}
    strips = {c["id"]: [[s, e] for s, e in strip_spans(texts[c["docId"]], c["start"], c["end"])] for c in chunks}
    return strips | {p.id: [[s, e] for s, e in strip_spans(p.text, 0, len(p.text))] for p in pages}


def build_strip_scores(
    questions: list[Question], strips: dict[str, list[list[int]]], texts: dict[str, str], reranker: Reranker
) -> dict[str, dict[str, float]]:
    """The evaluator's score for every (question, strip) pair. Strip ids are `<chunk or page id>/<index>`."""
    ids = [f"{source}/{i}" for source, spans in strips.items() for i in range(len(spans))]
    bodies = [texts[source][s:e] for source, spans in strips.items() for s, e in spans]
    return {
        q.id: {sid: round(s, SCORE_DECIMALS) for sid, s in zip(ids, reranker.scores(q.text, bodies), strict=True)}
        for q in questions
    }


def build_graph(
    source: GraphSource, chunks: list[dict], questions: list[Question], embedder: Embedder, reranker: Reranker
) -> dict:
    """The merged graph, its communities and layout, plus an e5 vector per entity name (a batch of its own, so no
    other vector moves) and the reranker's score of every (question, community report) pair, which stands in for the
    0-100 importance an LLM would give each report in global search."""
    graph = index_graph(source, chunks, XY_DECIMALS)
    vectors = embedder.passages([e.name for e in source.entities])
    for row, vector in zip(graph["entities"], vectors, strict=True):
        row["vector"] = _round(vector, VECTOR_DECIMALS)
    texts = [f"{r.title}\n{r.text}" for r in source.reports]
    graph["reportScores"] = {
        q.id: {r.id: round(s, SCORE_DECIMALS) for r, s in zip(source.reports, reranker.scores(q.text, texts), strict=True)}
        for q in questions
    }
    return graph


def build_answer_tokens(answers: list[Answer]) -> dict[str, list[str]]:
    return {a.id: display_tokens(a.text) for a in answers}


def build() -> dict:
    docs = load_documents()
    questions = load_questions(docs)
    pages, _ = load_web(docs)
    answers = load_answers(docs, questions, web=pages)
    claims = load_claims(answers)
    generated = load_generated_queries(questions)
    graph_source = load_graph(docs)
    embedder = Embedder()
    chunks, projections = build_chunks(docs, embedder)
    # One batch per kind of query: padding within a batch moves the last digit of a vector, so adding an agent query
    # must not change the numbers of the questions or of CRAG's rewrites.
    queries = build_queries(questions, embedder, projections)
    for kind in GENERATED_KINDS:
        queries |= build_queries([g for g in generated if g.kind == kind], embedder, projections)
    reranker = Reranker()
    rerank = build_rerank(questions, chunks["M"], reranker)
    strips = build_strips(docs, chunks["M"], pages)
    texts = {c["id"]: d.text for d in docs for c in chunks["M"] if c["docId"] == d.id} | {p.id: p.text for p in pages}
    strip_scores = build_strip_scores(questions, strips, texts, reranker)
    graph = build_graph(graph_source, chunks["M"], questions, embedder, reranker)
    items = context_items(chunks, strips, texts, pages, load_products(docs), graph_source)
    triad = build_triad(questions, answers, claims, items, reranker)
    manifest = {
        "embeddingModel": EMBEDDING_MODEL,
        "rerankerModel": RERANKER_MODEL,
        "revisions": {EMBEDDING_MODEL: EMBEDDING_REVISION, RERANKER_MODEL: RERANKER_REVISION},
        "rerankScore": "sigmoid of cross-encoder logit, M chunks only",
        "strips": f"CRAG knowledge strips: lines of each M chunk and web page, pieces under {MIN_CHARS} chars merged",
        "stripScores": "the same reranker, as CRAG's evaluator, for every (question, strip) pair",
        "tokenizer": "pythainlp newmm, codes kept whole, thai_stopwords removed",
        "triad": (
            "the same reranker as the RAG Triad's judge, scores aligned with triad.items (every chunk of every size, strip, "
            "web page, product row, report, and relation as the prompt prints it): context = question x item, "
            "claims = each claim of claims.json x item, answers = (question, answer text)"
        ),
        "answerTokens": "pythainlp newmm with whitespace kept, joined back they equal the answer text",
        "chunkParams": {size: {"size": p.size, "overlap": p.overlap} for size, p in CHUNK_PARAMS.items()},
        "versions": {pkg: version(pkg) for pkg in ("sentence-transformers", "transformers", "torch", "pythainlp")},
        "graph": (
            f"hand-written extraction (graph.json) merged per entity pair; Leiden seed 42 at resolutions {list(RESOLUTIONS)}; "
            "igraph Fruchterman-Reingold seed 42; entity vectors embed the name as a passage; "
            "reportScores: the reranker on (question, report title and text)"
        ),
    }
    answer_tokens = build_answer_tokens(answers)
    return {
        "manifest": manifest,
        "chunks": chunks,
        "queries": queries,
        "rerank": rerank,
        "strips": strips,
        "stripScores": strip_scores,
        "answerTokens": answer_tokens,
        "graph": graph,
        "triad": triad,
    }


def to_json(obj: object, depth: int = 0) -> str:
    """Readable diffs: structure is indented, each record (chunk, query, score table, token list, strip list) sits on
    one line."""
    record = isinstance(obj, dict) or (isinstance(obj, list) and all(isinstance(x, (str, list)) for x in obj))
    compact = depth >= 3 or (depth == 2 and record)
    if compact or not isinstance(obj, (dict, list)):
        return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    pad, inner = "  " * depth, "  " * (depth + 1)
    if isinstance(obj, dict):
        items = [f"{inner}{json.dumps(k, ensure_ascii=False)}: {to_json(v, depth + 1)}" for k, v in obj.items()]
        return "{\n" + ",\n".join(items) + f"\n{pad}}}"
    items = [f"{inner}{to_json(v, depth + 1)}" for v in obj]
    return "[\n" + ",\n".join(items) + f"\n{pad}]"


def write(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(to_json(data) + "\n", encoding="utf-8", newline="\n")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    data = build()
    write(OUTPUT, data)
    counts = ", ".join(f"{size}={len(rows)}" for size, rows in data["chunks"].items())
    strips = sum(len(s) for s in data["strips"].values())
    print(
        f"wrote {OUTPUT} (chunks {counts}; queries {len(data['queries'])}; strips {strips}; "
        f"answers {len(data['answerTokens'])}; triad items {len(data['triad']['items'])})"
    )
    words = build_line_words(site_texts(data))
    write(THAI_WORDS_OUTPUT, words)
    print(f"wrote {THAI_WORDS_OUTPUT} ({len(words['runs'])} Thai runs)")
