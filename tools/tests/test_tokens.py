from rag_tools.thai_tokens import display_tokens, tokenize


def test_codes_stay_single_tokens() -> None:
    tokens = tokenize("หน้าจอแอปขึ้นรหัส E-42 หมายความว่าอะไร")
    assert "E-42" in tokens
    assert "42" not in tokens and "e" not in tokens


def test_codes_are_protected_even_when_glued_to_thai() -> None:
    tokens = tokenize("รหัสE-24ขึ้นที่เครื่องFJ-500")
    assert "E-24" in tokens and "FJ-500" in tokens


def test_e42_and_e24_are_different_terms() -> None:
    assert "E-42" not in tokenize("รหัส E-24") and "E-24" not in tokenize("รหัส E-42")


def test_code_case_is_normalised() -> None:
    assert tokenize("e-42") == tokenize("E-42") == ["E-42"]


def test_thai_is_segmented_into_words() -> None:
    tokens = tokenize("แปรงหลักติดขัด")
    assert "แปรง" in tokens
    assert all(len(t) < len("แปรงหลักติดขัด") for t in tokens)


def test_whitespace_punctuation_and_stopwords_are_dropped() -> None:
    tokens = tokenize("ถอดแปรง , แล้ว ใส่กลับ !")
    assert all(t.strip() and t not in {",", "!"} for t in tokens)
    assert "และ" not in tokenize("แปรงและล้อ")
    assert "แปรง" in tokenize("แปรงและล้อ")


def test_corpus_names_and_loanwords_stay_whole() -> None:
    assert tokenize("หัวหน้าช่างคือคุณสมพร ใจเย็น") == ["หัวหน้า", "ช่าง", "สมพร", "ใจเย็น"]
    assert "แอป" in tokenize("เพิ่มเครื่องในแอป")
    assert tokenize("หุ่นยนต์ฝุ่นจางทุกรุ่น") == ["หุ่นยนต์", "ฝุ่นจาง", "รุ่น"]  # ทุก is a stopword; not ทุ + กรุ่น


def test_latin_words_are_lowercased() -> None:
    assert "lidar" in tokenize("เลเซอร์ LiDAR")


def test_display_tokens_keep_every_character() -> None:
    text = "ถ้ายังขึ้น E-42 ซ้ำ ให้กดฝาครอบเบา ๆ (ประมาณ 70 นาที) ข้อมูลไม่ได้บอกว่าอะไร"
    tokens = display_tokens(text)
    assert "".join(tokens) == text
    assert "E-42 " in tokens  # a code is one piece, with the space after it
    assert not any(t.isspace() for t in tokens)  # spaces ride on the word before them
    assert "บอกว่า" in tokens


def test_display_tokens_never_start_with_a_combining_mark() -> None:
    import unicodedata

    for token in display_tokens("แบตเตอรี่ใช้งานได้สั้นลง ผมยาวพันแปรงหลักเกือบทุกวัน เครื่องหลุดจาก Wi-Fi"):
        assert unicodedata.category(token[0]) != "Mn", token
