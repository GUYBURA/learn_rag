"""The hand-written graph extraction and its index, checked without loading models."""

import json

import pytest

from rag_tools.build import OUTPUT, XY_DECIMALS
from rag_tools.corpus import load_documents
from rag_tools.graph import Report, assign_reports, extraction_chunks, index_graph, load_graph, merge_edges, partition

BRUSH = ["t1001", "t1011", "t1034", "t1042", "t1064"]
CONNECTION = ["t1004", "t1026", "t1049", "t1068"]
BATTERY = ["t1023", "t1052", "t1071"]


@pytest.fixture(scope="module")
def committed() -> dict:
    return json.loads(OUTPUT.read_text(encoding="utf-8"))


def test_every_relation_quotes_its_document_inside_an_m_chunk(committed: dict) -> None:
    docs = {d.id: d.text for d in load_documents()}
    graph = load_graph(load_documents())  # raises if a span disagrees with its quote
    for r in graph.relations:
        e = r.evidence
        assert docs[e.doc_id][e.start : e.end] == e.quote
    chunks = extraction_chunks(graph.relations, committed["chunks"]["M"])
    assert len(chunks) == len(graph.relations)


def test_evidence_outside_every_m_chunk_fails(committed: dict) -> None:
    graph = load_graph(load_documents())
    with pytest.raises(ValueError, match="no M chunk"):
        extraction_chunks(graph.relations, [c for c in committed["chunks"]["M"] if c["docId"] != "suppliers"])


def test_a_community_without_a_report_fails_and_is_listed() -> None:
    graph = load_graph(load_documents())
    edges = merge_edges(graph.entities, graph.relations)
    levels = [partition(graph.entities, edges, 1.0)]
    names = {e.id: e.name for e in graph.entities}
    with pytest.raises(ValueError, match="level 0 community 0: ") as err:
        assign_reports(levels, [], names)
    assert str(err.value).count("community") > len(levels[0])  # every one of them is listed
    stray = Report("stray", ("fj-300",), "t", "x")
    with pytest.raises(ValueError, match="match no community: stray"):
        assign_reports(levels, [stray], names)


def test_rebuild_is_deterministic_and_matches_the_committed_fixture(committed: dict) -> None:
    graph = load_graph(load_documents())
    first = index_graph(graph, committed["chunks"]["M"], XY_DECIMALS)
    second = index_graph(graph, committed["chunks"]["M"], XY_DECIMALS)
    assert first == second
    stored = committed["graph"]
    assert first["relations"] == stored["relations"]
    assert first["edges"] == stored["edges"]
    assert first["levels"] == stored["levels"]
    assert [{k: e[k] for k in ("id", "degree", "xy")} for e in stored["entities"]] == first["entities"]


def test_the_multi_hop_path_is_in_the_graph() -> None:
    graph = load_graph(load_documents())
    pairs = {frozenset((e["source"], e["target"])) for e in merge_edges(graph.entities, graph.relations)}
    path = ["fj-700", "battery-700", "warycell", "rayong"]
    assert all(frozenset(p) in pairs for p in zip(path, path[1:]))


def test_every_fine_community_lies_inside_one_coarse_community(committed: dict) -> None:
    coarse, fine = committed["graph"]["levels"]
    assert len(fine["communities"]) > len(coarse["communities"])
    for f in fine["communities"]:
        assert any(set(f["members"]) <= set(c["members"]) for c in coarse["communities"]), f["id"]


def test_ticket_complaints_form_their_own_communities(committed: dict) -> None:
    for level in committed["graph"]["levels"]:
        home = {m: c["id"] for c in level["communities"] for m in c["members"]}
        themes = [{home[t] for t in tickets} for tickets in (BRUSH, CONNECTION, BATTERY)]
        assert all(len(t) == 1 for t in themes), level["resolution"]
        assert len(set.union(*themes)) == 3
