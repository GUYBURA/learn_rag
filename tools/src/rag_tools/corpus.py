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


def _check_span(label: str, span: Span, by_id: dict[str, Document]) -> None:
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


def load_answers(docs: list[Document], questions: list[Question], source_dir: Path = SOURCE_DIR) -> list[Answer]:
    raw = json.loads((source_dir / "answers.json").read_text(encoding="utf-8"))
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
    by_id = {d.id: d for d in docs}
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
