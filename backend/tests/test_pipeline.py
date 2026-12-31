from types import SimpleNamespace as Obj

import pymupdf
import pytest

from app import answer as answer_module
from app.answer import answer_locally, build_answer
from app.ingest import CHUNK_WORDS, UnreadablePdf, make_chunks, page_image, read_pages


def make_pdf(*pages: str) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        doc.new_page().insert_text((72, 72), text)
    return doc.tobytes()


def test_pages_keep_their_order():
    pages, _ = read_pages(make_pdf("first page", "", "third page"))
    assert [p.strip() for p in pages] == ["first page", "", "third page"]


def test_page_image_only_for_real_pages(tmp_path):
    path = tmp_path / "notes.pdf"
    path.write_bytes(make_pdf("one", "two"))
    assert page_image(path, 2).startswith(b"\x89PNG")
    assert page_image(path, 0) is None
    assert page_image(path, 3) is None


def test_pdf_without_text_is_rejected():
    with pytest.raises(UnreadablePdf, match="scanned"):
        read_pages(make_pdf(""))


def test_non_pdf_is_rejected():
    with pytest.raises(UnreadablePdf, match="valid PDF"):
        read_pages(b"hello, I am a text file")


@pytest.mark.parametrize("words_per_line", [10, 1000])
def test_chunks_fit_the_model_and_lose_nothing(words_per_line):
    words = [f"w{i}" for i in range(1000)]
    text = "\n".join(" ".join(words[i : i + words_per_line]) for i in range(0, 1000, words_per_line))
    chunks = [c["content"] for c in make_chunks([text], set())]
    assert all(len(c.split()) <= CHUNK_WORDS for c in chunks)
    assert {w for c in chunks for w in c.split()} == set(words)
    assert set(chunks[0].split()) & set(chunks[1].split()), "neighbouring chunks should overlap"


def test_long_notes_become_one_chunk_per_section():
    doc = pymupdf.open()
    body = "\n".join(["An agent observes its surroundings and then acts on them."] * 6)
    for number, heading in enumerate(["Introduction to AI", "History of AI", "Intelligent Agents"], 1):
        page = doc.new_page()
        page.insert_text((72, 40), "MCA Semester 3", fontsize=9)
        page.insert_text((72, 90), f"{number}. {heading}", fontsize=18)
        page.insert_text((72, 120), f"{body} It is an algo-\nrithm for {heading}.")
        page.insert_text((300, 800), f"Page {number}", fontsize=9)
    doc.new_page().insert_text((72, 90), body)
    chunks = make_chunks(*read_pages(doc.tobytes()))
    assert [(c["page"], c["section"]) for c in chunks] == [
        (1, "1. Introduction to AI"), (2, "2. History of AI"), (3, "3. Intelligent Agents"), (4, "3. Intelligent Agents"),
    ]
    assert "algorithm" in chunks[0]["content"]
    assert not any("MCA" in c["content"] or "Page" in c["content"] for c in chunks)


CHUNKS = [
    {"document_id": 7, "title": "DBMS", "page": 3, "content": "..."},
    {"document_id": 7, "title": "DBMS", "page": 9, "content": "..."},
    {"document_id": 7, "title": "DBMS", "page": 3, "content": "..."},
]


def block(text, *cited):
    citations = [Obj(document_index=i, cited_text=f"quote\n{i}") for i in cited]
    return Obj(type="text", text=text, citations=citations or None)


def test_citations_point_to_the_right_page():
    result = build_answer([Obj(type="thinking"), block("A.", 1), block(" And "), block("B.\n", 0, 2)], CHUNKS)
    assert result["text"] == "A. [1](#source-1) And B. [2](#source-2)\n"
    assert [(s["page"], s["quotes"]) for s in result["sources"]] == [(9, ["quote 1"]), (3, ["quote 0", "quote 2"])]


def test_citations_do_not_break_tables_or_code():
    assert build_answer([block("| a | b |\n", 0)], CHUNKS)["text"] == "| a | b [1](#source-1) |\n"
    assert build_answer([block("```\nx\n```", 0)], CHUNKS)["text"] == "```\nx\n```\n\n[1](#source-1)\n\n"


def test_local_model_numbers_become_page_links(monkeypatch):
    monkeypatch.setattr(answer_module, "ask_local", lambda *_: "A [2]. B [1][3]. C [1, 9]. D.")
    result = answer_locally("q", CHUNKS, [])
    # Excerpts 1 and 3 are the same page, so they are one source. 9 doesn't exist and is dropped.
    assert result["text"] == "A [1](#source-1). B [2](#source-2). C [2](#source-2). D."
    assert [s["page"] for s in result["sources"]] == [9, 3]
