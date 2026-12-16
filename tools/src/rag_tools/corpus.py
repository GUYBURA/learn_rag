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
            doc = by_id.get(span.doc_id)
            if doc is None:
                raise ValueError(f"{q.id}: unknown docId {span.doc_id}")
            if doc.text[span.start : span.end] != span.quote:
                raise ValueError(
                    f"{q.id}: span {span.doc_id}[{span.start}:{span.end}] does not match its quote; "
                    "run `uv run --project tools locate-evidence`"
                )
    return questions
