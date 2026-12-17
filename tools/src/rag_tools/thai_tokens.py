"""Thai word segmentation with PyThaiNLP newmm; codes such as E-42 or FJ-500 stay single tokens.

`tokenize` gives BM25 terms. `display_tokens` gives the word pieces the browser reveals one at a time when it
animates scripted LLM text: they keep every character, so joining them gives back the text exactly. `line_words`
gives the same words for one run of Thai letters, so the browser wraps lines only between them.
"""

import re
import unicodedata

from pythainlp.corpus import thai_stopwords, thai_words
from pythainlp.tokenize import word_tokenize
from pythainlp.util import dict_trie

CODE_PATTERN = re.compile(r"[A-Za-z]+-\d+")
_STOPWORDS = frozenset(thai_stopwords())

# Words in the corpus that newmm's dictionary lacks: without them names and loanwords break into syllables
# (สมพร -> สม + พร, แอป -> แอ + ป). Add new names here when the corpus gains them.
CORPUS_WORDS = frozenset(
    {
        "แอป", "ฝุ่นจาง", "ลิเธียม", "ไจโรสโคป", "อินดัสทรี", "ซอก", "นาที",
        "ศรีพลังงาน", "วารีเซลล์", "ทองมอเตอร์", "พลาสติกรุ่งเรือง", "ไลน์ออปติก", "ปลวกแดง",
        "สมพร", "อรุณี", "ซูไรดา", "ประเสริฐ", "กมลวรรณ", "ธนพล", "นภัสสร", "ศิริพร", "วรวุฒิ", "สุรเชษฐ์", "จันทร์เพ็ญ",
    }
)  # fmt: skip
# Rare dictionary words that win newmm's tie-break wrongly here: ทุกรุ่น would become ทุ + กรุ่น.
NOT_WORDS = frozenset({"กรุ่น"})
_DICTIONARY = dict_trie((set(thai_words()) | CORPUS_WORDS) - NOT_WORDS)
# Only for the typing reveal of scripted answers, so BM25 terms stay as they are: บอกว่า would become บอ + กว่า.
_DISPLAY_DICTIONARY = dict_trie((set(thai_words()) | CORPUS_WORDS | {"บอกว่า"}) - NOT_WORDS)


def _is_word(token: str) -> bool:
    return any(unicodedata.category(ch)[0] in ("L", "N") for ch in token)


def _segment(text: str) -> list[str]:
    tokens = word_tokenize(text, custom_dict=_DICTIONARY, engine="newmm", keep_whitespace=False)
    return [t.lower() for t in tokens if _is_word(t) and t not in _STOPWORDS]


def tokenize(text: str) -> list[str]:
    tokens: list[str] = []
    pos = 0
    for match in CODE_PATTERN.finditer(text):
        tokens += _segment(text[pos : match.start()])
        tokens.append(match.group().upper())
        pos = match.end()
    tokens += _segment(text[pos:])
    return tokens


def display_tokens(text: str) -> list[str]:
    pieces: list[str] = []

    def segment(part: str) -> None:
        pieces.extend(word_tokenize(part, custom_dict=_DISPLAY_DICTIONARY, engine="newmm", keep_whitespace=True))

    pos = 0
    for match in CODE_PATTERN.finditer(text):
        segment(text[pos : match.start()])
        pieces.append(match.group())
        pos = match.end()
    segment(text[pos:])
    # Whitespace rides on the word before it, so a reveal never shows a lone space as a step.
    tokens: list[str] = []
    for piece in (p for p in pieces if p):
        if tokens and piece.isspace():
            tokens[-1] += piece
        else:
            tokens.append(piece)
    if "".join(tokens) != text:
        raise ValueError(f"display tokens lost characters: {text!r}")
    return tokens


def line_words(run: str) -> list[str]:
    """The words of one run of Thai letters, which a line may break between but never inside."""
    words = word_tokenize(run, custom_dict=_DISPLAY_DICTIONARY, engine="newmm", keep_whitespace=True)
    if "".join(words) != run:
        raise ValueError(f"line words lost characters: {run!r}")
    return words
