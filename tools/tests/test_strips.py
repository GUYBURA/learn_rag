from rag_tools.strips import MIN_CHARS, strip_spans

LONG_A = "ก" * MIN_CHARS
LONG_B = "ข" * MIN_CHARS


def test_one_strip_per_line_trimmed() -> None:
    text = f"  {LONG_A}  \n{LONG_B}\n"
    assert [text[s:e] for s, e in strip_spans(text, 0, len(text))] == [LONG_A, LONG_B]


def test_a_short_piece_joins_the_strip_before_it() -> None:
    text = f"{LONG_A}\nสั้น\n{LONG_B}"
    assert [text[s:e] for s, e in strip_spans(text, 0, len(text))] == [f"{LONG_A}\nสั้น", LONG_B]


def test_a_short_piece_at_the_start_joins_the_strip_after_it() -> None:
    text = f"ท้าย\n{LONG_A}\n{LONG_B}"
    assert [text[s:e] for s, e in strip_spans(text, 0, len(text))] == [f"ท้าย\n{LONG_A}", LONG_B]


def test_offsets_point_into_the_whole_text_and_stay_inside_the_range() -> None:
    text = f"xx\n{LONG_A}\n{LONG_B}\nyy"
    start, end = 3, 3 + len(LONG_A) + 1 + len(LONG_B)
    spans = strip_spans(text, start, end)
    assert spans == [(start, start + len(LONG_A)), (end - len(LONG_B), end)]
    assert all(start <= s < e <= end for s, e in spans)


def test_blank_range_has_no_strips() -> None:
    assert strip_spans("\n  \n", 0, 4) == []
