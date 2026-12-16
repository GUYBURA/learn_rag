"""locate-evidence: fill start/end of every span in questions.json from its quote.

Authors write the quote; this tool computes the offsets. A quote must occur exactly once in its document.
"""

import json
import sys

from rag_tools.corpus import SOURCE_DIR, load_documents


def locate(text: str, quote: str) -> int:
    first = text.find(quote)
    if first < 0:
        raise ValueError(f"quote not found: {quote!r}")
    if text.find(quote, first + 1) >= 0:
        raise ValueError(f"quote occurs more than once: {quote!r}")
    return first


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    docs = {d.id: d for d in load_documents()}
    path = SOURCE_DIR / "questions.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    for q in raw["questions"]:
        for span in (*q["gold"], *q.get("decoy", [])):
            start = locate(docs[span["docId"]].text, span["quote"])
            span["start"] = start
            span["end"] = start + len(span["quote"])
    path.write_text(json.dumps(raw, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"updated offsets in {path}")
