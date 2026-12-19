"""Source data contract: documents and questions written by hand in src/data/source/."""

import json
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SOURCE_DIR = REPO_ROOT / "src" / "data" / "source"
GENERATED_DIR = REPO_ROOT / "src" / "data" / "generated"


@dataclass(frozen=True)
class Document:
    id: str
    title: str
    kind: str
    text: str


@dataclass(frozen=True)
class Span:
    doc_id: str
    start: int
    end: int
    quote: str


@dataclass(frozen=True)
class Question:
    id: str
    text: str
    gold: tuple[Span, ...]
    decoy: tuple[Span, ...]


def assert_bmp(label: str, text: str) -> None:
    """Character offsets must mean the same thing in Python (code points) and JS (UTF-16 units)."""
    for i, ch in enumerate(text):
        if ord(ch) > 0xFFFF:
            raise ValueError(f"{label}: character outside the BMP at offset {i}: U+{ord(ch):X}")


def load_documents(source_dir: Path = SOURCE_DIR) -> list[Document]:
    raw = json.loads((source_dir / "corpus.json").read_text(encoding="utf-8"))
    docs = [Document(d["id"], d["title"], d["kind"], d["text"]) for d in raw["documents"]]
    ids = [d.id for d in docs]
    if len(set(ids)) != len(ids):
        raise ValueError("duplicate document id")
    for d in docs:
        assert_bmp(d.id, d.text)
        if "\r" in d.text:
            raise ValueError(f"{d.id}: text must use \\n line endings only")
    return docs


def _span(raw: dict) -> Span:
    return Span(raw["docId"], raw["start"], raw["end"], raw["quote"])


def _check_span(label: str, span: Span, by_id: "dict[str, Document] | dict[str, Document | WebPage]") -> None:
    doc = by_id.get(span.doc_id)
    if doc is None:
        raise ValueError(f"{label}: unknown docId {span.doc_id}")
    if doc.text[span.start : span.end] != span.quote:
        raise ValueError(
            f"{label}: span {span.doc_id}[{span.start}:{span.end}] does not match its quote; "
            "run `uv run --project tools locate-evidence`"
        )


def load_questions(docs: list[Document], source_dir: Path = SOURCE_DIR) -> list[Question]:
    raw = json.loads((source_dir / "questions.json").read_text(encoding="utf-8"))
    by_id = {d.id: d for d in docs}
    questions = [
        Question(
            q["id"],
            q["text"],
            tuple(_span(s) for s in q["gold"]),
            tuple(_span(s) for s in q.get("decoy", [])),
        )
        for q in raw["questions"]
    ]
    for q in questions:
        assert_bmp(q.id, q.text)
        for span in (*q.gold, *q.decoy):
            _check_span(q.id, span, by_id)
    return questions


@dataclass(frozen=True)
class WebPage:
    """A scripted web search result. Not part of the corpus: only CRAG's web search returns it."""

    id: str
    title: str
    site: str
    text: str


def load_web(docs: list[Document], source_dir: Path = SOURCE_DIR) -> tuple[list[WebPage], dict[str, list[str]]]:
    """The scripted web pages, and the pages each generated query returns, in order."""
    raw = json.loads((source_dir / "web.json").read_text(encoding="utf-8"))
    pages = [WebPage(p["id"], p["title"], p["site"], p["text"]) for p in raw["pages"]]
    ids = [p.id for p in pages] + [d.id for d in docs]
    if len(set(ids)) != len(ids):
        raise ValueError("a web page id repeats, or repeats a document id")
    for p in pages:
        assert_bmp(p.id, p.text)
        if "\r" in p.text:
            raise ValueError(f"{p.id}: text must use \\n line endings only")
        if not p.site.endswith(".example"):
            raise ValueError(f"{p.id}: sites are fictional and use the reserved .example domain")
    known = {p.id for p in pages}
    searches = {s["query"]: list(s["results"]) for s in raw["searches"]}
    for query, results in searches.items():
        if not results or set(results) - known:
            raise ValueError(f"search {query}: results must be known web pages")
    return pages, searches


@dataclass(frozen=True)
class GeneratedQuery:
    """A query an LLM would write mid-pipeline (CRAG's rewrite, an agent's search), scripted here and registered so it
    gets fixtures."""

    id: str
    source: str  # the question it was generated from
    kind: str
    text: str


GENERATED_KINDS = ("rewrite", "agent")


def load_generated_queries(questions: list[Question], source_dir: Path = SOURCE_DIR) -> list[GeneratedQuery]:
    raw = json.loads((source_dir / "queries.json").read_text(encoding="utf-8"))
    queries = [GeneratedQuery(q["id"], q["from"], q["kind"], q["text"]) for q in raw["queries"]]
    question_ids = {q.id for q in questions}
    ids = [q.id for q in queries]
    if len(set(ids)) != len(ids) or set(ids) & question_ids:
        raise ValueError("generated query ids must be unique and differ from question ids")
    for q in queries:
        assert_bmp(q.id, q.text)
        if q.source not in question_ids:
            raise ValueError(f"{q.id}: unknown question {q.source}")
        if q.kind not in GENERATED_KINDS:
            raise ValueError(f"{q.id}: kind must be one of {GENERATED_KINDS}")
    return queries


VERDICTS = ("correct", "partial", "wrong", "none")


@dataclass(frozen=True)
class Answer:
    """Scripted LLM output. The first answer of a question whose evidence is all in the context wins."""

    id: str
    query_id: str
    verdict: str
    text: str
    note: str
    fallback: bool
    requires_evidence: tuple[Span, ...]


def load_answers(
    docs: list[Document], questions: list[Question], source_dir: Path = SOURCE_DIR, web: list[WebPage] | None = None
) -> list[Answer]:
    """Answer evidence may quote a document or, for answers written from CRAG's web search, a web page."""
    raw = json.loads((source_dir / "answers.json").read_text(encoding="utf-8"))
    pages = load_web(docs, source_dir)[0] if web is None else web
    answers = [
        Answer(
            a["id"],
            a["queryId"],
            a["verdict"],
            a["text"],
            a["note"],
            a.get("fallback", False),
            tuple(_span(s) for s in a["requiresEvidence"]),
        )
        for a in raw["answers"]
    ]
    by_id: dict[str, Document | WebPage] = {d.id: d for d in docs} | {p.id: p for p in pages}
    if len({a.id for a in answers}) != len(answers):
        raise ValueError("duplicate answer id")
    for a in answers:
        assert_bmp(a.id, a.text)
        if a.verdict not in VERDICTS:
            raise ValueError(f"{a.id}: verdict must be one of {VERDICTS}")
        if a.fallback and a.requires_evidence:
            raise ValueError(f"{a.id}: a fallback answer needs no evidence")
        if not a.fallback and not a.requires_evidence:
            raise ValueError(f"{a.id}: only the fallback may have no evidence")
        for span in a.requires_evidence:
            _check_span(a.id, span, by_id)
    for q in questions:
        mine = [a for a in answers if a.query_id == q.id]
        if not mine or not mine[-1].fallback or any(a.fallback for a in mine[:-1]):
            raise ValueError(f"{q.id}: needs answers ending in exactly one fallback")
    unknown = {a.query_id for a in answers} - {q.id for q in questions}
    if unknown:
        raise ValueError(f"answers for unknown questions: {sorted(unknown)}")
    return answers


@dataclass(frozen=True)
class Claim:
    """One statement of a scripted answer, as a range of its text: the unit the groundedness leg checks."""

    start: int
    end: int
    quote: str


def load_claims(answers: list[Answer], source_dir: Path = SOURCE_DIR) -> dict[str, tuple[Claim, ...]]:
    """Every answer has an entry. Only a fallback, which says nothing but that the context lacks the answer, may have
    no claims. Claims are in text order and do not overlap."""
    raw = json.loads((source_dir / "claims.json").read_text(encoding="utf-8"))["claims"]
    by_id = {a.id: a for a in answers}
    missing, unknown = sorted(by_id.keys() - raw.keys()), sorted(raw.keys() - by_id.keys())
    if missing or unknown:
        raise ValueError(f"claims.json: answers without claims {missing}, claims for unknown answers {unknown}")
    claims = {aid: tuple(Claim(c["start"], c["end"], c["quote"]) for c in raw[aid]) for aid in by_id}
    for aid, mine in claims.items():
        text = by_id[aid].text
        if not mine and not by_id[aid].fallback:
            raise ValueError(f"claims.json: {aid} needs at least one claim")
        end = 0
        for c in mine:
            if not (end <= c.start < c.end <= len(text)):
                raise ValueError(f"claims.json: {aid} claim [{c.start}:{c.end}] is outside its text or out of order")
            if text[c.start : c.end] != c.quote:
                raise ValueError(f"claims.json: {aid} claim [{c.start}:{c.end}] does not match its quote; run locate-evidence")
            end = c.end
    return claims
