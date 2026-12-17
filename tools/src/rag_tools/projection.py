"""PCA to 2D for the vector map. Display only: ranking always uses the full vectors."""

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Pca2d:
    mean: np.ndarray
    components: np.ndarray  # shape (2, dim)

    def project(self, vectors: np.ndarray) -> np.ndarray:
        return (vectors - self.mean) @ self.components.T


def fit_pca_2d(vectors: np.ndarray) -> Pca2d:
    mean = vectors.mean(axis=0)
    _, _, vt = np.linalg.svd(vectors - mean, full_matrices=False)
    components = vt[:2].copy()
    # SVD fixes each axis only up to sign; pin it so the map never mirrors between rebuilds.
    for row in components:
        if row[np.argmax(np.abs(row))] < 0:
            row *= -1
    return Pca2d(mean=mean, components=components)
