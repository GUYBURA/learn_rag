"""locate-evidence: fill start/end of every span in questions.json, answers.json and graph.json from its quote, and
of every claim in claims.json from its quote in the answer text.

Authors write the quote; this tool computes the offsets. A quote must occur exactly once in its document.
"""

import json
import sys

from rag_tools.corpus import SOURCE_DIR, load_documents, load_web


def locate(text: str, quote: str) -> int:
    first = text.find(quote)
    if first < 0:
        raise ValueError(f"quote not found: {quote!r}")
    if text.find(quote, first + 1) >= 0:
        raise ValueError(f"quote occurs more than once: {quote!r}")
    return first


# file name -> [(list key, span keys inside each item)]; a key holds a list of spans or one span
SPAN_FILES = {
    "questions.json": [("questions", ("gold", "decoy"))],
    "answers.json": [("answers", ("requiresEvidence",))],
    "graph.json": [("relations", ("evidence",)), ("partials", ("requiresEvidence",))],
}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    corpus = load_documents()
    docs = {d.id: d.text for d in corpus} | {p.id: p.text for p in load_web(corpus)[0]}  # answers may quote the web
    for name, lists in SPAN_FILES.items():
        path = SOURCE_DIR / name
        raw = json.loads(path.read_text(encoding="utf-8"))
        for list_key, span_keys in lists:
            for item in raw[list_key]:
                values = [item[key] for key in span_keys if key in item]
                for span in (s for v in values for s in ([v] if isinstance(v, dict) else v)):
                    start = locate(docs[span["docId"]], span["quote"])
                    span["start"] = start
                    span["end"] = start + len(span["quote"])
        path.write_text(json.dumps(raw, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        print(f"updated offsets in {path}")
    path = SOURCE_DIR / "claims.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    answers = {a["id"]: a["text"] for a in json.loads((SOURCE_DIR / "answers.json").read_text(encoding="utf-8"))["answers"]}
    for answer_id, claims in raw["claims"].items():
        for claim in claims:
            start = locate(answers[answer_id], claim["quote"])
            claim["start"] = start
            claim["end"] = start + len(claim["quote"])
    path.write_text(json.dumps(raw, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"updated offsets in {path}")
