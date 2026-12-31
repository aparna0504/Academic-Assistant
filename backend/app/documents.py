"""Study material: upload, approval, versions and reading."""
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .activity import audit, notify, notify_class
from .auth import current_user, get_subject, require
from .db import connect
from .ingest import UnreadablePdf, make_chunks, page_image, read_pages, to_pdf
from .search import delete_chunks, embed_chunks, has_chunks, save_chunks

router = APIRouter()

UPLOADS = Path(__file__).parent.parent / "uploads"
MAX_UPLOAD_MB = 50
Kind = Literal["notes", "syllabus", "question_paper"]


class Decision(BaseModel):
    approve: bool


def process_missing() -> None:
    """Process documents that aren't in the vector database. Runs when the backend starts."""
    with connect() as conn:
        ids = [r["id"] for r in conn.execute("SELECT id FROM documents ORDER BY id")]
    for document_id in ids:
        path = _pdf_path(document_id)
        if path.exists() and not has_chunks(document_id):
            chunks = make_chunks(*read_pages(path.read_bytes()))
            save_chunks(document_id, chunks, embed_chunks(chunks))


@router.get("/subjects/{subject_id}/documents")
def list_documents(subject_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id)
        statuses = ["approved"] if user["role"] == "student" else ["approved", "pending", "rejected"]
        return conn.execute(
            """SELECT id, title, description, page_count, kind, module, status, version FROM documents
               WHERE subject_id = %s AND status = ANY(%s) ORDER BY kind, module NULLS FIRST, title, version""",
            (subject_id, statuses),
        ).fetchall()


@router.post("/subjects/{subject_id}/documents", status_code=201)
def upload_document(
    subject_id: int,
    file: UploadFile,
    title: str = Form(min_length=1, max_length=200, pattern=r"\S"),
    description: str = Form("", max_length=1000),
    kind: Kind = Form("notes"),
    module: int | None = Form(None, ge=1, le=12),
    replaces_id: int | None = Form(None),
    user=Depends(current_user),
):
    with connect() as conn:
        subject = get_subject(conn, user, subject_id, teach=True)
        old = None
        if replaces_id:
            old = conn.execute(
                """SELECT kind, series, (SELECT max(version) FROM documents v WHERE v.series = d.series) AS newest
                   FROM documents d WHERE id = %s AND subject_id = %s AND status = 'approved'""",
                (replaces_id, subject_id),
            ).fetchone()
            if not old:
                raise HTTPException(404, "The document to replace was not found.")
        needs_approval = (
            user["role"] != "hod" and conn.execute("SELECT hod_approves_notes FROM settings").fetchone()["hod_approves_notes"]
        )

    if file.size and file.size > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"The file is larger than {MAX_UPLOAD_MB} MB.")
    try:
        pdf = to_pdf(file.file.read())
        pages, headings = read_pages(pdf)
    except UnreadablePdf as error:
        raise HTTPException(422, str(error))
    chunks = make_chunks(pages, headings)
    vectors = embed_chunks(chunks)

    with connect() as conn:
        document = conn.execute(
            """INSERT INTO documents (subject_id, title, description, page_count, kind, module, version, series, uploaded_by, status)
               VALUES (%s, %s, %s, %s, %s, %s, %s, coalesce(%s, currval('documents_id_seq')), %s, 'pending') RETURNING *""",
            (
                subject_id,
                title.strip(),
                description.strip(),
                len(pages),
                old["kind"] if old else kind,
                module,
                old["newest"] + 1 if old else 1,
                old and old["series"],
                user["id"],
            ),
        ).fetchone()
        save_chunks(document["id"], chunks, vectors)
        if needs_approval:
            hods = conn.execute(
                "SELECT id FROM users WHERE role = 'hod' AND active AND course_id = %s", (subject["course_id"],)
            )
            notify(
                conn,
                [h["id"] for h in hods],
                f"{document['title']} ({subject['name']}) needs your approval.",
                f"/subject/{subject_id}/material",
            )
        else:
            _publish(conn, document, subject)
        audit(conn, user, f"Uploaded {document['title']} to {subject['name']}")
        _pdf_path(document["id"]).write_bytes(pdf)

    return {
        "id": document["id"],
        "needs_approval": needs_approval,
        # Scanned pages inside a typed PDF can't be searched, so the uploader should know.
        "pages_without_text": [n for n, text in enumerate(pages, 1) if not text.strip()],
    }


@router.put("/documents/{document_id}/decision", status_code=204)
def decide(document_id: int, body: Decision, user=Depends(require("hod", "admin"))):
    with connect() as conn:
        document, subject = _get_document(conn, user, document_id)
        if document["status"] != "pending":
            raise HTTPException(409, "This has already been decided.")
        if body.approve:
            _publish(conn, document, subject)
        else:
            conn.execute("UPDATE documents SET status = 'rejected' WHERE id = %s", (document_id,))
        word = "approved" if body.approve else "rejected"
        if document["uploaded_by"]:
            notify(conn, [document["uploaded_by"]], f"{document['title']} was {word}.", f"/subject/{subject['id']}/material")
        audit(conn, user, f"{word.capitalize()} {document['title']} in {subject['name']}")


@router.delete("/documents/{document_id}", status_code=204)
def delete_document(document_id: int, user=Depends(current_user)):
    with connect() as conn:
        document, subject = _get_document(conn, user, document_id)
        if not subject["teaches"] and user["role"] != "admin":
            raise HTTPException(403, "Your account can't do this.")
        # Deleting a published document also deletes the versions it replaced.
        deleted = conn.execute(
            """DELETE FROM documents WHERE id = %(id)s
               OR (%(published)s AND series = %(series)s AND status = 'replaced') RETURNING id""",
            {**document, "published": document["status"] == "approved"},
        ).fetchall()
        audit(conn, user, f"Deleted {document['title']} from {subject['name']}")
    for row in deleted:
        _pdf_path(row["id"]).unlink(missing_ok=True)
        delete_chunks(row["id"])


@router.get("/documents/{document_id}/versions")
def earlier_versions(document_id: int, user=Depends(current_user)):
    with connect() as conn:
        document, subject = _get_document(conn, user, document_id)
        get_subject(conn, user, subject["id"], staff=True)
        return conn.execute(
            """SELECT id, title, page_count, version, uploaded_at FROM documents
               WHERE series = %s AND status = 'replaced' ORDER BY version DESC""",
            (document["series"],),
        ).fetchall()


@router.put("/documents/{document_id}/restore", status_code=204)
def restore_version(document_id: int, user=Depends(current_user)):
    """Go back to an earlier version. It was approved before, so it isn't approved again."""
    with connect() as conn:
        document, subject = _get_document(conn, user, document_id)
        get_subject(conn, user, subject["id"], teach=True)
        if document["status"] != "replaced":
            raise HTTPException(409, "Only an earlier version can be restored.")
        _publish(conn, document, subject)
        audit(conn, user, f"Restored version {document['version']} of {document['title']} in {subject['name']}")


@router.get("/documents/{document_id}")
def document_details(document_id: int, user=Depends(current_user)):
    with connect() as conn:
        document, _ = _get_document(conn, user, document_id)
    return {"id": document["id"], "title": document["title"], "page_count": document["page_count"]}


@router.get("/documents/{document_id}/file")
def download_document(document_id: int, user=Depends(current_user)):
    with connect() as conn:
        _get_document(conn, user, document_id)
    path = _pdf_path(document_id)
    if not path.exists():
        raise HTTPException(404, "Not found.")
    return FileResponse(path, media_type="application/pdf")


@router.get("/documents/{document_id}/pages/{page}")
def open_page(document_id: int, page: int, user=Depends(current_user)):
    """The page as an image, for phones, which can't open a PDF at a given page."""
    with connect() as conn:
        _get_document(conn, user, document_id)
    path = _pdf_path(document_id)
    image = page_image(path, page) if path.exists() else None
    if image is None:
        raise HTTPException(404, "Page not found.")
    return Response(image, media_type="image/png")


def _get_document(conn, user: dict, document_id: int) -> tuple[dict, dict]:
    document = conn.execute("SELECT * FROM documents WHERE id = %s", (document_id,)).fetchone()
    # Students may open replaced versions, because old answers still point to them.
    if not document or (user["role"] == "student" and document["status"] not in ("approved", "replaced")):
        raise HTTPException(404, "Not found.")
    return document, get_subject(conn, user, document["subject_id"])


def _publish(conn, document: dict, subject: dict) -> None:
    replaced = conn.execute(
        "UPDATE documents SET status = 'replaced' WHERE series = %s AND status = 'approved'", (document["series"],)
    ).rowcount
    conn.execute("UPDATE documents SET status = 'approved' WHERE id = %s", (document["id"],))
    what = "Updated" if replaced else "New"
    notify_class(conn, subject, f"{what} in {subject['name']}: {document['title']}", f"/subject/{subject['id']}/material")


def _pdf_path(document_id: int) -> Path:
    return UPLOADS / f"{document_id}.pdf"
