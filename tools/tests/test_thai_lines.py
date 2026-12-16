from rag_tools.thai_lines import GENERATED_DIR, build_line_words, source_files
from rag_tools.thai_tokens import line_words


def test_line_words_keep_the_words_chrome_splits() -> None:
    # Chrome's dictionary wraps this as แล้วนำมาบ | วกกัน.
    assert line_words("แล้วนำมาบวกกัน") == ["แล้ว", "นำมา", "บวก", "กัน"]


def test_line_words_keep_corpus_names_whole() -> None:
    assert "ฝุ่นจาง" in line_words("หุ่นยนต์ฝุ่นจางทุกรุ่น")


def test_one_sorted_entry_per_thai_run() -> None:
    words = build_line_words(["ใช้ RRF รวม 2 ลิสต์ แล้วนำมาบวกกัน", "รวม (ลิสต์)"])
    assert words["runs"] == [["รวม"], ["ลิสต์"], ["แล้ว", "นำมา", "บวก", "กัน"], ["ใช้"]]


def test_scans_site_copy_but_not_tests_or_generated_output() -> None:
    names = {p.name for p in source_files()}
    assert {"glossary.ts", "AnswerScene.tsx", "corpus.json"} <= names
    assert not any(p.name.endswith(".test.ts") or GENERATED_DIR in p.parents for p in source_files())
