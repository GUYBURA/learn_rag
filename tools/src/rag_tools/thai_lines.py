"""The newmm words of every run of Thai letters the site can show, so lines wrap only between words.

Chrome breaks Thai lines with its own dictionary, which splits words that newmm keeps whole: แล้วนำมาบวกกัน wraps
as แล้วนำมาบ | วกกัน. The browser never segments Thai, so this lists the words of each Thai run in the site's
source files (Thai copy in .ts and .tsx, the hand-written data) and in the generated fixtures (BM25 terms,
answer tokens). src/thai/ renders each word as a unit a line cannot break inside.

build-fixtures writes the list with the fixtures. After editing only Thai copy in src/, `build-thai-words`
rewrites it alone from the committed fixtures, without loading the models.
"""

import json
import re
import sys
from collections.abc import Iterable, Iterator
from pathlib import Path

from rag_tools.corpus import GENERATED_DIR, REPO_ROOT
from rag_tools.thai_tokens import line_words

OUTPUT = GENERATED_DIR / "thai-words.json"
SRC_DIR = REPO_ROOT / "src"
THAI_RUN = re.compile(r"[\u0E00-\u0E7F]+")


def source_files() -> list[Path]:
    """Where the site's Thai text is written: the same files src/thai/words.test.ts scans."""
    return sorted(
        p
        for p in SRC_DIR.rglob("*")
        if p.suffix in (".ts", ".tsx", ".json") and not p.name.endswith(".test.ts") and GENERATED_DIR not in p.parents
    )


def strings_in(value: object) -> Iterator[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from strings_in(v)
    elif isinstance(value, list):
        for v in value:
            yield from strings_in(v)


def build_line_words(texts: Iterable[str]) -> dict:
    runs = sorted({run for text in texts for run in THAI_RUN.findall(text)})
    return {
        "segmenter": "pythainlp newmm with the answer-token dictionary, one entry per run of Thai letters",
        "runs": [line_words(run) for run in runs],
    }


def site_texts(fixtures: dict) -> Iterator[str]:
    for path in source_files():
        yield path.read_text(encoding="utf-8")
    yield from strings_in(fixtures)


def main() -> None:
    from rag_tools.build import OUTPUT as FIXTURES
    from rag_tools.build import write

    sys.stdout.reconfigure(encoding="utf-8")
    words = build_line_words(site_texts(json.loads(FIXTURES.read_text(encoding="utf-8"))))
    write(OUTPUT, words)
    print(f"wrote {OUTPUT} ({len(words['runs'])} Thai runs)")
