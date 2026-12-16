"""Leiden community detection with a fixed seed. Entity extraction that feeds it arrives in Phase 5."""

import igraph as ig
import leidenalg

DEFAULT_SEED = 42


def leiden_communities(
    num_nodes: int,
    edges: list[tuple[int, int]],
    weights: list[float] | None = None,
    resolution: float = 1.0,
    seed: int = DEFAULT_SEED,
) -> list[int]:
    """Community id for each node, numbered by first appearance so ids are stable across runs."""
    graph = ig.Graph(n=num_nodes, edges=edges)
    partition = leidenalg.find_partition(
        graph,
        leidenalg.RBConfigurationVertexPartition,
        weights=weights,
        resolution_parameter=resolution,
        seed=seed,
    )
    renumber: dict[int, int] = {}
    return [renumber.setdefault(c, len(renumber)) for c in partition.membership]
