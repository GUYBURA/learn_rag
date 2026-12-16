"""build-fixtures: regenerate src/data/generated/ from src/data/source/ and the site's Thai copy.

Everything on screen marked `precomputed` comes from here: chunk spans, BM25 tokens, embeddings, PCA positions
and reranker scores. It also segments the scripted answers into words for the typing reveal, because the browser
never segments Thai, and lists the words of every Thai run the site shows (thai-words.json) so lines wrap only
between words. The output is deterministic, so a rebuild without source changes yields identical bytes.
"""

import json
import sys
from importlib.metadata import version
from pathlib import Path

import numpy as np

from rag_tools.chunking import CHUNK_PARAMS, chunk_spans
from rag_tools.corpus import GENERATED_DIR, Answer, Document, Question, load_answers, load_documents, load_questions
from rag_tools.models import EMBEDDING_MODEL, EMBEDDING_REVISION, RERANKER_MODEL, RERANKER_REVISION, Embedder, Reranker
from rag_tools.projection import Pca2d, fit_pca_2d
from rag_tools.thai_lines import OUTPUT as THAI_WORDS_OUTPUT
from rag_tools.thai_lines import build_line_words, site_texts
from rag_tools.thai_tokens import display_tokens, tokenize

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


def build_queries(questions: list[Question], embedder: Embedder, projections: dict[str, Pca2d]) -> dict[str, dict]:
    vectors = embedder.queries([q.text for q in questions])
    return {
        q.id: {
            "text": q.text,
            "tokens": tokenize(q.text),
            "xy": {size: _round(pca.project(vector[None, :])[0], XY_DECIMALS) for size, pca in projections.items()},
            "vector": _round(vector, VECTOR_DECIMALS),
        }
        for q, vector in zip(questions, vectors, strict=True)
    }


def build_rerank(questions: list[Question], chunks: list[dict], reranker: Reranker) -> dict[str, dict[str, float]]:
    texts = [c["text"] for c in chunks]
    return {
        q.id: {c["id"]: round(s, SCORE_DECIMALS) for c, s in zip(chunks, reranker.scores(q.text, texts), strict=True)}
        for q in questions
    }


def build_answer_tokens(answers: list[Answer]) -> dict[str, list[str]]:
    return {a.id: display_tokens(a.text) for a in answers}


def build() -> dict:
    docs = load_documents()
    questions = load_questions(docs)
    answers = load_answers(docs, questions)
    embedder = Embedder()
    chunks, projections = build_chunks(docs, embedder)
    queries = build_queries(questions, embedder, projections)
    rerank = build_rerank(questions, chunks["M"], Reranker())
    manifest = {
        "embeddingModel": EMBEDDING_MODEL,
        "rerankerModel": RERANKER_MODEL,
        "revisions": {EMBEDDING_MODEL: EMBEDDING_REVISION, RERANKER_MODEL: RERANKER_REVISION},
        "rerankScore": "sigmoid of cross-encoder logit, M chunks only",
        "tokenizer": "pythainlp newmm, codes kept whole, thai_stopwords removed",
        "answerTokens": "pythainlp newmm with whitespace kept, joined back they equal the answer text",
        "chunkParams": {size: {"size": p.size, "overlap": p.overlap} for size, p in CHUNK_PARAMS.items()},
        "versions": {pkg: version(pkg) for pkg in ("sentence-transformers", "transformers", "torch", "pythainlp")},
    }
    answer_tokens = build_answer_tokens(answers)
    return {"manifest": manifest, "chunks": chunks, "queries": queries, "rerank": rerank, "answerTokens": answer_tokens}


def to_json(obj: object, depth: int = 0) -> str:
    """Readable diffs: structure is indented, each record (chunk, query, score table, token list) sits on one line."""
    tokens = isinstance(obj, list) and all(isinstance(x, str) for x in obj)
    compact = depth >= 3 or (depth == 2 and (isinstance(obj, dict) or tokens))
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
    print(f"wrote {OUTPUT} (chunks {counts}; queries {len(data['queries'])}; answers {len(data['answerTokens'])})")
    words = build_line_words(site_texts(data))
    write(THAI_WORDS_OUTPUT, words)
    print(f"wrote {THAI_WORDS_OUTPUT} ({len(words['runs'])} Thai runs)")
