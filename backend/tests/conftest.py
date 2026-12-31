"""The tests use their own database, so they never touch real data."""
import os

import psycopg
import pytest

SERVER = "postgresql://127.0.0.1:5433"
os.environ["DATABASE_URL"] = f"{SERVER}/academic_assistant_test"


@pytest.fixture
def client(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from app import auth, documents, search
    from app.main import app

    with psycopg.connect(f"{SERVER}/postgres", autocommit=True) as conn:
        conn.execute("DROP DATABASE IF EXISTS academic_assistant_test")
        conn.execute("CREATE DATABASE academic_assistant_test")
    # The tests stand in for Claude, so a local model chosen in .env must not answer instead.
    monkeypatch.delenv("AI_PROVIDER", raising=False)
    monkeypatch.setattr(documents, "UPLOADS", tmp_path)
    monkeypatch.setattr(search, "CHROMA_DIR", tmp_path / "chroma")
    search._collection.cache_clear()
    auth._failures.clear()
    with TestClient(app) as client:
        yield client
