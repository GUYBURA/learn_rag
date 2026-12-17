"""Graph RAG indexing from the hand-written extraction in src/data/source/graph.json.

graph.json stands in for an LLM reading each M chunk: entities, and relations that quote their evidence. This module
merges relations between the same pair into weighted edges, partitions the graph with Leiden at two resolutions, lays
it out with a fixed seed, and pairs each community with its hand-written report. Reports are written after seeing the
real partition, so a community without one fails the build and is listed.
"""

import json
import random
from dataclasses import dataclass
from pathlib import Path

import igraph as ig
import numpy as np

from rag_tools.communities import DEFAULT_SEED, leiden_communities
from rag_tools.corpus import SOURCE_DIR, Document, Span, _check_span, _span, assert_bmp

ENTITY_TYPES = ("product", "part", "error-code", "company", "place", "service-center", "ticket", "concept")
# Coarse first, then fine. RBConfiguration at 1.0 is plain modularity; a higher resolution favours smaller communities.
# On this graph every community at 1.5 lies inside one at 1.0, so the two levels form a hierarchy as in GraphRAG.
RESOLUTIONS = (1.0, 1.5)
LAYOUT_ITERATIONS = 500


@dataclass(frozen=True)
class Entity:
    id: str
    name: str
    type: str
    aliases: tuple[str, ...]


@dataclass(frozen=True)
class Relation:
    source: str
    target: str
    label: str
    evidence: Span


@dataclass(frozen=True)
class Report:
    id: str
    members: tuple[str, ...]  # sorted entity ids: the community the report was written for
    title: str
    text: str


@dataclass(frozen=True)
class GraphSource:
    entities: list[Entity]
    relations: list[Relation]
    reports: list[Report]


def load_graph(docs: list[Document], source_dir: Path = SOURCE_DIR) -> GraphSource:
    raw = json.loads((source_dir / "graph.json").read_text(encoding="utf-8"))
    entities = [Entity(e["id"], e["name"], e["type"], tuple(e["aliases"])) for e in raw["entities"]]
    relations = [Relation(r["source"], r["target"], r["label"], _span(r["evidence"])) for r in raw["relations"]]
    reports = [Report(r["id"], tuple(r["members"]), r["title"], r["text"]) for r in raw["reports"]]
    ids = [e.id for e in entities]
    if len(set(ids)) != len(ids):
        raise ValueError("duplicate entity id")
    by_doc = {d.id: d for d in docs}
    for e in entities:
        assert_bmp(e.id, e.name)
        if e.type not in ENTITY_TYPES:
            raise ValueError(f"{e.id}: type must be one of {ENTITY_TYPES}")
    for i, r in enumerate(relations):
        label = f"relation {i} ({r.source} -> {r.target})"
        if r.source not in ids or r.target not in ids or r.source == r.target:
            raise ValueError(f"{label}: source and target must be two known entities")
        _check_span(label, r.evidence, by_doc)
    linked = {r.source for r in relations} | {r.target for r in relations}
    if unlinked := [i for i in ids if i not in linked]:
        raise ValueError(f"entities with no relation: {unlinked}")
    if len({r.id for r in reports}) != len(reports):
        raise ValueError("duplicate report id")
    for r in reports:
        assert_bmp(r.id, r.text)
        if list(r.members) != sorted(set(r.members)) or set(r.members) - set(ids):
            raise ValueError(f"report {r.id}: members must be known entity ids, sorted, without repeats")
    return GraphSource(entities, relations, reports)


def extraction_chunks(relations: list[Relation], chunks: list[dict]) -> list[str]:
    """The M chunk whose extraction found each relation: the first one that holds its whole evidence."""
    found = []
    for i, r in enumerate(relations):
        e = r.evidence
        chunk = next((c for c in chunks if c["docId"] == e.doc_id and c["start"] <= e.start and e.end <= c["end"]), None)
        if chunk is None:
            raise ValueError(f"relation {i} ({r.source} -> {r.target}): evidence lies in no M chunk: {e.quote!r}")
        found.append(chunk["id"])
    return found


def merge_edges(entities: list[Entity], relations: list[Relation]) -> list[dict]:
    """Relations between the same pair, in either direction, become one undirected edge weighted by their count.
    Edges are in order of first appearance, each with its endpoints in entity order."""
    index = {e.id: i for i, e in enumerate(entities)}
    weights: dict[tuple[str, str], int] = {}
    for r in relations:
        pair = tuple(sorted((r.source, r.target), key=index.__getitem__))
        weights[pair] = weights.get(pair, 0) + 1
    return [{"source": s, "target": t, "weight": w} for (s, t), w in weights.items()]


def partition(entities: list[Entity], edges: list[dict], resolution: float) -> list[list[str]]:
    """Leiden communities, each a sorted list of entity ids, numbered by the first entity that belongs to them."""
    index = {e.id: i for i, e in enumerate(entities)}
    membership = leiden_communities(
        len(entities),
        [(index[e["source"]], index[e["target"]]) for e in edges],
        weights=[float(e["weight"]) for e in edges],
        resolution=resolution,
        seed=DEFAULT_SEED,
    )
    communities: list[list[str]] = [[] for _ in range(max(membership) + 1)]
    for e, c in zip(entities, membership, strict=True):
        communities[c].append(e.id)
    return [sorted(c) for c in communities]


def assign_reports(levels: list[list[list[str]]], reports: list[Report], names: dict[str, str]) -> list[list[dict]]:
    """Pair every community with the report written for exactly its members. Fails listing every community that
    has none, and every report that matches no community."""
    by_members = {r.members: r.id for r in reports}
    missing = [
        f"  level {level} community {i}: {', '.join(members)} ({', '.join(names[m] for m in members)})"
        for level, communities in enumerate(levels)
        for i, members in enumerate(communities)
        if tuple(members) not in by_members
    ]
    used = {tuple(m) for communities in levels for m in communities}
    unused = [r.id for r in reports if r.members not in used]
    if missing or unused:
        lines = ["community reports do not match the partition; write them in src/data/source/graph.json"]
        if missing:
            lines += ["communities with no report:", *missing]
        if unused:
            lines += [f"reports that match no community: {', '.join(unused)}"]
        raise ValueError("\n".join(lines))
    return [
        [{"id": f"{level}-{i}", "members": members, "reportId": by_members[tuple(members)]} for i, members in enumerate(communities)]
        for level, communities in enumerate(levels)
    ]


def layout(entities: list[Entity], edges: list[dict]) -> np.ndarray:
    """Fruchterman-Reingold with a fixed seed, scaled into [0, 1] on the longer axis. Never computed in the browser."""
    index = {e.id: i for i, e in enumerate(entities)}
    graph = ig.Graph(n=len(entities), edges=[(index[e["source"]], index[e["target"]]) for e in edges])
    ig.set_random_number_generator(random.Random(DEFAULT_SEED))
    try:
        coords = graph.layout_fruchterman_reingold(weights=[e["weight"] for e in edges], niter=LAYOUT_ITERATIONS)
    finally:
        ig.set_random_number_generator(random)
    xy = np.array(coords.coords, dtype=float)
    xy -= xy.min(axis=0)
    return xy / xy.max()


def index_graph(source: GraphSource, chunks: list[dict], xy_decimals: int) -> dict:
    """Everything the graph fixture holds except what needs a model (entity vectors, report scores)."""
    entities, relations = source.entities, source.relations
    edges = merge_edges(entities, relations)
    degree = {e.id: 0 for e in entities}
    for edge in edges:
        degree[edge["source"]] += 1
        degree[edge["target"]] += 1
    names = {e.id: e.name for e in entities}
    levels = assign_reports([partition(entities, edges, r) for r in RESOLUTIONS], source.reports, names)
    return {
        "entities": [
            {"id": e.id, "degree": degree[e.id], "xy": [round(float(v), xy_decimals) for v in xy]}
            for e, xy in zip(entities, layout(entities, edges), strict=True)
        ],
        "relations": [
            {"source": r.source, "target": r.target, "chunkId": chunk}
            for r, chunk in zip(relations, extraction_chunks(relations, chunks), strict=True)
        ],
        "edges": edges,
        "levels": [{"resolution": r, "communities": c} for r, c in zip(RESOLUTIONS, levels, strict=True)],
    }
