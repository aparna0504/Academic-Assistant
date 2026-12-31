"""The vector database: embeddings, and finding the chunks closest to a question."""
import random
from functools import lru_cache
from pathlib import Path

import chromadb
import numpy as np
from fastembed import TextEmbedding

from .db import connect

MODEL = "BAAI/bge-small-en-v1.5"
MODEL_DIR = Path(__file__).parent.parent / ".models"
CHROMA_DIR = Path(__file__).parent.parent / ".chroma"
# The model was trained to expect this in front of questions (not documents).
QUESTION_PREFIX = "Represent this sentence for searching relevant passages: "
TOP_K = 8


@lru_cache(maxsize=1)
def _model() -> TextEmbedding:
    return TextEmbedding(MODEL, cache_dir=str(MODEL_DIR))


@lru_cache(maxsize=1)
def _collection() -> chromadb.Collection:
    client = chromadb.PersistentClient(CHROMA_DIR, chromadb.Settings(anonymized_telemetry=False))
    return client.get_or_create_collection("chunks", embedding_function=None, configuration={"hnsw": {"space": "cosine"}})


def embed(texts: list[str]) -> list[np.ndarray]:
    # A small batch keeps memory low on an 8 GB laptop.
    return list(_model().embed(texts, batch_size=16))


def embed_chunks(chunks: list[dict]) -> list[np.ndarray]:
    # The section name says what a chunk is about when its own text doesn't.
    return embed([f"{c['section']}\n{c['content']}" for c in chunks])


def save_chunks(document_id: int, chunks: list[dict], vectors: list[np.ndarray]) -> None:
    _collection().upsert(
        ids=[f"{document_id}-{n}" for n in range(len(chunks))],
        embeddings=vectors,
        documents=[c["content"] for c in chunks],
        metadatas=[{"document_id": document_id, "page": c["page"], "section": c["section"]} for c in chunks],
    )


def delete_chunks(document_id: int) -> None:
    _collection().delete(where={"document_id": document_id})


def has_chunks(document_id: int) -> bool:
    return bool(_collection().get(where={"document_id": document_id}, limit=1, include=[])["ids"])


def find_chunks(question: str, subject_id: int, earlier: list[str] = []) -> tuple[list[dict], int | None]:
    """The closest chunks in a subject's approved material, and the topic they belong to.

    `earlier` holds the previous questions of the conversation, newest first.
    """
    with connect() as conn:
        titles = approved_documents(conn, subject_id)
        topics = conn.execute("SELECT id, name FROM topics WHERE subject_id = %s ORDER BY id", (subject_id,)).fetchall()
    if not titles:
        return [], None
    # "Give an example" only makes sense with the questions before it, but a new question is clearer alone.
    # So search both ways and keep the closest results.
    searches = [question, "\n".join([question, *earlier])] if earlier else [question]
    vectors = embed([QUESTION_PREFIX + s for s in searches])
    found = _collection().query(
        query_embeddings=vectors,
        n_results=TOP_K,
        where={"document_id": {"$in": list(titles)}},
        include=["documents", "metadatas", "embeddings", "distances"],
    )
    matches = sorted((d, s, n) for s, distances in enumerate(found["distances"]) for n, d in enumerate(distances))
    chunks = []
    for _, s, n in matches:
        m = found["metadatas"][s][n]
        chunk = {
            "document_id": m["document_id"], "title": titles[m["document_id"]], "page": m["page"],
            "content": found["documents"][s][n],
        }
        if chunk not in chunks:
            chunks.append(chunk)
    chunks = chunks[:TOP_K]
    if not chunks or not topics:
        return chunks, None
    # A question like "What is BCNF?" doesn't look like the topic name "Normalisation",
    # but the notes that answer it do, so compare the topics with both.
    _, s, n = matches[0]
    closeness = np.array(embed([t["name"] for t in topics])) @ (vectors[s] + found["embeddings"][s][n])
    return chunks, topics[int(closeness.argmax())]["id"]


def approved_documents(conn, subject_id: int, kind: str | None = None, module: int | None = None) -> dict[int, str]:
    """The titles of a subject's approved documents, by id."""
    rows = conn.execute(
        """SELECT id, title FROM documents WHERE subject_id = %(subject)s AND status = 'approved'
           AND (%(kind)s::text IS NULL OR kind = %(kind)s) AND (%(module)s::int IS NULL OR module = %(module)s)""",
        {"subject": subject_id, "kind": kind, "module": module},
    )
    return {r["id"]: r["title"] for r in rows}


def chunks_about(topics: list[str], document_ids: list[int], limit: int) -> list[str]:
    """The text closest to each topic, without repeats."""
    if not document_ids:
        return []
    found = _collection().query(
        query_embeddings=embed(topics), n_results=8, where={"document_id": {"$in": document_ids}}, include=["documents"]
    )
    # The best match for every topic comes first, so the limit doesn't leave a topic out.
    return list(dict.fromkeys(text for texts in zip(*found["documents"]) for text in texts))[:limit]


def random_chunks(document_ids: list[int], limit: int) -> list[str]:
    if not document_ids:
        return []
    ids = _collection().get(where={"document_id": {"$in": document_ids}}, include=[])["ids"]
    if not ids:
        return []
    return _collection().get(ids=random.sample(ids, min(limit, len(ids))), include=["documents"])["documents"]
