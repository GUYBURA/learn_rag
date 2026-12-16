"""Embedding and reranking with the models AGENTS.md names. CPU only, so every rebuild gives the same numbers."""

import numpy as np
from sentence_transformers import CrossEncoder, SentenceTransformer

EMBEDDING_MODEL = "intfloat/multilingual-e5-small"
RERANKER_MODEL = "BAAI/bge-reranker-v2-m3"
# Pinned Hub commits: an upstream model update must not silently change every number on screen.
EMBEDDING_REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
RERANKER_REVISION = "953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e"


class Embedder:
    def __init__(self) -> None:
        self._model = SentenceTransformer(EMBEDDING_MODEL, revision=EMBEDDING_REVISION, device="cpu")

    def _encode(self, texts: list[str]) -> np.ndarray:
        return self._model.encode(texts, batch_size=16, normalize_embeddings=True, convert_to_numpy=True)

    def passages(self, texts: list[str]) -> np.ndarray:
        return self._encode([f"passage: {t}" for t in texts])

    def queries(self, texts: list[str]) -> np.ndarray:
        return self._encode([f"query: {t}" for t in texts])


class Reranker:
    def __init__(self) -> None:
        self._model = CrossEncoder(RERANKER_MODEL, revision=RERANKER_REVISION, device="cpu", max_length=512)

    def scores(self, query: str, passages: list[str]) -> list[float]:
        """Relevance in [0, 1] (sigmoid of the cross-encoder logit) for each passage."""
        raw = self._model.predict([(query, p) for p in passages], batch_size=8, convert_to_numpy=True)
        return [float(s) for s in raw]
