"""BM25 tokens. Thai is segmented with PyThaiNLP newmm; codes such as E-42 or FJ-500 stay single tokens."""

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
