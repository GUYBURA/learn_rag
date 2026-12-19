import json
import shutil
from pathlib import Path

import pytest

from rag_tools.corpus import SOURCE_DIR, load_answers, load_claims, load_documents, load_questions


def answers(source_dir: Path = SOURCE_DIR):
    docs = load_documents(source_dir)
    return load_answers(docs, load_questions(docs, source_dir), source_dir)


def edited(tmp_path: Path, edit) -> Path:
    shutil.copytree(SOURCE_DIR, tmp_path, dirs_exist_ok=True)
    path = tmp_path / "claims.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    edit(raw["claims"])
    path.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    return tmp_path


def test_every_answer_has_claims_and_only_fallbacks_have_none() -> None:
    all_answers = answers()
    claims = load_claims(all_answers)
    assert set(claims) == {a.id for a in all_answers}
    assert {a.id for a in all_answers if not claims[a.id]} == {a.id for a in all_answers if a.fallback}


def test_an_answer_missing_from_claims_fails(tmp_path: Path) -> None:
    source = edited(tmp_path, lambda c: c.pop("multi-hop-half"))
    with pytest.raises(ValueError, match="multi-hop-half"):
        load_claims(answers(source), source)


def test_a_range_outside_the_answer_text_fails(tmp_path: Path) -> None:
    def stretch(c: dict) -> None:
        c["multi-hop-half"][0]["end"] = 10_000

    source = edited(tmp_path, stretch)
    with pytest.raises(ValueError, match="outside its text"):
        load_claims(answers(source), source)


def test_a_range_that_does_not_match_its_quote_fails(tmp_path: Path) -> None:
    def shift(c: dict) -> None:
        c["multi-hop-half"][0]["start"] += 1

    source = edited(tmp_path, shift)
    with pytest.raises(ValueError, match="does not match"):
        load_claims(answers(source), source)


def test_an_answer_that_is_not_a_fallback_needs_a_claim(tmp_path: Path) -> None:
    source = edited(tmp_path, lambda c: c.update({"multi-hop-half": []}))
    with pytest.raises(ValueError, match="at least one claim"):
        load_claims(answers(source), source)
