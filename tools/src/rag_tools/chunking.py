"""Split a document into overlapping character spans.

Cuts happen only at whitespace. Thai separates phrases and sentences with spaces, so a whitespace cut never
lands between a consonant and its vowel or tone mark, and never inside a code such as E-42.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class ChunkParams:
    size: int  # target maximum length in characters
    overlap: int  # target characters shared with the previous chunk


CHUNK_PARAMS: dict[str, ChunkParams] = {
    "S": ChunkParams(size=160, overlap=30),
    "M": ChunkParams(size=320, overlap=60),
    "L": ChunkParams(size=640, overlap=120),
}


def chunk_spans(text: str, params: ChunkParams) -> list[tuple[int, int]]:
    n = len(text)
    starts = [i for i in range(n) if not text[i].isspace() and (i == 0 or text[i - 1].isspace())]
    ends = [i + 1 for i in range(n) if not text[i].isspace() and (i + 1 == n or text[i + 1].isspace())]
    if not starts:
        return []

    spans: list[tuple[int, int]] = []
    start = starts[0]
    prev_end = start
    while True:
        fitting = [e for e in ends if prev_end < e <= start + params.size]
        if not fitting:
            # The overlap leaves no room for the next word: drop the overlap for this chunk.
            start = next(s for s in starts if s > prev_end) if spans else start
            fitting = [e for e in ends if prev_end < e <= start + params.size]
        # A run without whitespace longer than `size` becomes one oversized chunk rather than a mid-word cut.
        end = fitting[-1] if fitting else next(e for e in ends if e > prev_end)
        prev_end = end
        spans.append((start, end))
        if end == ends[-1]:
            return spans
        target = end - params.overlap
        later = [s for s in starts if start < s <= end]
        if not later:
            later = [next(s for s in starts if s > end)]
        start = min(later, key=lambda s: (abs(s - target), s))
