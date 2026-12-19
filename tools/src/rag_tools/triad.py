"""The RAG Triad's judge scores: the reranker on every pair the evaluate step can need.

Every item a pipeline can put in front of the LLM gets one id and one text, the same the site uses: a chunk of any size
(Naive can change size), a CRAG strip, a whole web page (the agent's web_search), a product row, a community report
and a relation as the prompt prints it. Scores are stored as lists aligned with `items`, which keeps the file small.
"""

import json

from rag_tools.corpus import SOURCE_DIR, Answer, Claim, Document, Question, Span, WebPage, _check_span
from rag_tools.graph import GraphSource
from rag_tools.models import Reranker

SCORE_DECIMALS = 6


def load_products(docs: list[Document], source_dir=SOURCE_DIR) -> dict[str, str]:
    """The agent's product table: product id -> the row's text."""
    raw = json.loads((source_dir / "agent.json").read_text(encoding="utf-8"))["products"]
    by_id = {d.id: d for d in docs}
    rows = {}
    for p in raw:
        row = Span(p["row"]["docId"], p["row"]["start"], p["row"]["end"], p["row"]["quote"])
        _check_span(f"product {p['id']}", row, by_id)
        rows[p["id"]] = row.quote
    return rows


def context_items(
    chunks: dict[str, list[dict]],
    strips: dict[str, list[list[int]]],
    texts: dict[str, str],
    pages: list[WebPage],
    products: dict[str, str],
    graph: GraphSource,
) -> dict[str, str]:
    names = {e.id: e.name for e in graph.entities}
    kinds = [
        [(c["id"], c["text"]) for rows in chunks.values() for c in rows],
        [(f"{source}/{i}", texts[source][s:e]) for source, spans in strips.items() for i, (s, e) in enumerate(spans)],
        [(p.id, p.text) for p in pages],
        [(f"product:{pid}", text) for pid, text in products.items()],
        [(r.id, f"{r.title}\n{r.text}") for r in graph.reports],
        [(f"relation:{i}", f"{names[r.source]} → {names[r.target]}: {r.label}") for i, r in enumerate(graph.relations)],
    ]
    items = dict(pair for kind in kinds for pair in kind)
    if len(items) != sum(len(kind) for kind in kinds):
        raise ValueError("two context items share an id")
    return items


def build_triad(
    questions: list[Question],
    answers: list[Answer],
    claims: dict[str, tuple[Claim, ...]],
    items: dict[str, str],
    reranker: Reranker,
) -> dict:
    ids, bodies = list(items), list(items.values())
    asked = {q.id: q.text for q in questions}
    # One call for every pair first, so the misses are batched by length across the whole set
    queries = [q.text for q in questions] + [c.quote for a in answers for c in claims[a.id]]
    reranker.score_pairs([(query, body) for query in queries for body in bodies])

    def row(query: str) -> list[float]:
        return [round(s, SCORE_DECIMALS) for s in reranker.scores(query, bodies)]

    return {
        "items": ids,
        # context relevance: the question against every item
        "context": {q.id: row(q.text) for q in questions},
        # groundedness: each claim of each answer against every item, in claims.json order
        "claims": {a.id: [row(c.quote) for c in claims[a.id]] for a in answers},
        # answer relevance: the answer's own question against its text
        "answers": {
            a.id: round(s, SCORE_DECIMALS)
            for a, s in zip(answers, reranker.score_pairs([(asked[a.query_id], a.text) for a in answers]), strict=True)
        },
    }
