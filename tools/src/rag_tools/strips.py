"""Knowledge strips for CRAG's refinement (Yan et al. 2024, section 4.4): decompose a retrieved passage into small
units, score each with the evaluator, keep the relevant ones.

The paper treats a result of one or two sentences as one strip and splits a longer one into units of a few
sentences. Thai marks no sentence ends, and every line of this corpus is one entry (an error code, a ticket, a
question and its answer), so a strip is a line of the passage. A piece shorter than MIN_CHARS, such as the tail of a
line that a chunk boundary cut, joins the strip before it (or after it, at the start), so no strip is a stray word.
"""

MIN_CHARS = 40


def strip_spans(text: str, start: int, end: int) -> list[tuple[int, int]]:
    """Strips of text[start:end] as (start, end) offsets into `text`, in order, covering every non-space character."""
    pieces: list[tuple[int, int]] = []
    pos = start
    while pos < end:
        newline = text.find("\n", pos, end)
        line_end = end if newline == -1 else newline
        s, e = pos, line_end
        while s < e and text[s].isspace():
            s += 1
        while e > s and text[e - 1].isspace():
            e -= 1
        if s < e:
            pieces.append((s, e))
        pos = line_end + 1
    merged: list[tuple[int, int]] = []
    for s, e in pieces:
        if merged and (e - s < MIN_CHARS or merged[-1][1] - merged[-1][0] < MIN_CHARS):
            merged[-1] = (merged[-1][0], e)
        else:
            merged.append((s, e))
    return merged
