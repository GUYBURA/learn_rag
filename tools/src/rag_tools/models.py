"""Embedding and reranking with the models AGENTS.md names. CPU only, so every rebuild gives the same numbers."""

import hashlib
import json
from pathlib import Path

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


CACHE_DIR = Path(__file__).resolve().parents[2] / ".cache"
SAVE_EVERY = 256  # pairs scored between saves, so an interrupted build resumes where it stopped


class Reranker:
    """Scores are kept on disk per (query, passage) pair: the RAG Triad scores tens of thousands of pairs, at about 5
    a second on CPU. A pair's score does not depend on what else shares its batch (checked to 6 decimals), so a
    cached score equals a fresh one, and the misses can be batched by length to cut padding."""

    def __init__(self) -> None:
        self._model = CrossEncoder(RERANKER_MODEL, revision=RERANKER_REVISION, device="cpu", max_length=512)
        self._path = CACHE_DIR / f"rerank-{RERANKER_REVISION}.json"
        self._cache: dict[str, float] = json.loads(self._path.read_text(encoding="utf-8")) if self._path.exists() else {}

    @staticmethod
    def _key(query: str, passage: str) -> str:
        return hashlib.sha256(f"{query}\x00{passage}".encode()).hexdigest()

    def _save(self) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(json.dumps(self._cache), encoding="utf-8")

    def score_pairs(self, pairs: list[tuple[str, str]]) -> list[float]:
        """Relevance in [0, 1] (sigmoid of the cross-encoder logit) for each (query, passage) pair."""
        keys = [self._key(q, p) for q, p in pairs]
        misses = sorted({k: pair for k, pair in zip(keys, pairs) if k not in self._cache}.items(), key=lambda kv: len(kv[1][0]) + len(kv[1][1]))
        for i in range(0, len(misses), SAVE_EVERY):
            part = misses[i : i + SAVE_EVERY]
            raw = self._model.predict([pair for _, pair in part], batch_size=8, convert_to_numpy=True)
            self._cache.update((k, float(s)) for (k, _), s in zip(part, raw, strict=True))
            self._save()
        return [self._cache[k] for k in keys]

    def scores(self, query: str, passages: list[str]) -> list[float]:
        return self.score_pairs([(query, p) for p in passages])
