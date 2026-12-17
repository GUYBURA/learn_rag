import json

import numpy as np

from rag_tools.build import to_json
from rag_tools.communities import leiden_communities
from rag_tools.projection import fit_pca_2d


def two_cliques_with_bridge() -> list[tuple[int, int]]:
    left = [(a, b) for a in range(4) for b in range(a + 1, 4)]
    right = [(a + 4, b + 4) for a, b in left]
    return left + right + [(3, 4)]


def test_leiden_finds_the_two_cliques() -> None:
    membership = leiden_communities(8, two_cliques_with_bridge())
    assert membership == [0, 0, 0, 0, 1, 1, 1, 1]


def test_leiden_is_repeatable_with_a_fixed_seed() -> None:
    rng = np.random.default_rng(0)
    edges = sorted({tuple(sorted(map(int, rng.choice(30, 2, replace=False)))) for _ in range(80)})
    assert leiden_communities(30, edges) == leiden_communities(30, edges)


def test_pca_recovers_a_plane_and_pins_the_sign() -> None:
    rng = np.random.default_rng(1)
    coords = rng.normal(size=(50, 2)) * [3.0, 1.0]
    basis = np.linalg.qr(rng.normal(size=(5, 2)))[0].T  # 2 orthonormal directions in 5D
    vectors = coords @ basis + 7.0
    pca = fit_pca_2d(vectors)
    projected = pca.project(vectors)
    # Distances inside the plane survive the projection exactly.
    assert np.allclose(np.linalg.norm(projected[0] - projected[1]), np.linalg.norm(vectors[0] - vectors[1]))
    assert np.allclose(pca.project(pca.mean[None, :]), 0)
    for row in pca.components:
        assert row[np.argmax(np.abs(row))] > 0
    flipped = fit_pca_2d(-vectors)
    assert np.allclose(np.abs(flipped.components), np.abs(pca.components))


def test_to_json_round_trips_and_keeps_thai_readable() -> None:
    data = {"chunks": {"M": [{"id": "M:a:0", "text": "แปรง", "vector": [0.1, -0.2]}]}, "rerank": {"q": {"M:a:0": 0.5}}}
    out = to_json(data)
    assert json.loads(out) == data
    assert "แปรง" in out
    assert '\n      {"id":"M:a:0","text":"แปรง","vector":[0.1,-0.2]}\n' in out  # one record per line
