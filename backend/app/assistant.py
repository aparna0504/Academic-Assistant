"""The AI doubt assistant, its history, and feedback on its answers."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from .activity import audit, notify
from .answer import answer
from .auth import current_user, get_subject
from .claude import AIUnavailable
from .db import connect
from .search import find_chunks

router = APIRouter()

COLUMNS = "q.id, q.question, q.answer, q.sources, q.helpful, q.comment, q.rated_at, q.correction, q.pinned, q.created_at"


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    chat_id: int | None = None  # empty starts a new conversation


class Feedback(BaseModel):
    helpful: bool
    comment: str | None = Field(None, max_length=1000)


class Correction(BaseModel):
    correction: str | None = Field(None, max_length=5000)
    pinned: bool


def check_daily_limit(conn, user: dict) -> None:
    """Every AI request costs money, so students get a set number a day."""
    if user["role"] != "student":
        return
    used = conn.execute(
        """SELECT (SELECT count(*) FROM questions
                   WHERE user_id = %(id)s AND created_at > current_date AND answer IS NOT NULL)
                + (SELECT count(*) FROM quizzes WHERE created_by = %(id)s AND created_at > current_date) AS used""",
        user,
    ).fetchone()["used"]
    limit = conn.execute("SELECT daily_question_limit FROM settings").fetchone()["daily_question_limit"]
    if used >= limit:
        raise HTTPException(429, f"You've used all {limit} AI requests for today. Try again tomorrow.")


@router.post("/subjects/{subject_id}/ask")
def ask(subject_id: int, body: Question, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id)
        check_daily_limit(conn, user)
        chat = _get_chat(conn, user, subject_id, body.chat_id) if body.chat_id else []
    chunks, topic_id = find_chunks(body.question, subject_id, [q["question"] for q in chat[:-4:-1]])
    if not chunks:
        raise HTTPException(409, "This subject has no approved notes yet.")

    error = None
    try:
        result = answer(body.question, chunks, [q for q in chat if q["answer"] or q["correction"]][-5:])
        if not result["sources"]:
            topic_id = None  # the notes don't cover it, so it says nothing about a topic
    except AIUnavailable as unavailable:
        # Search still worked, so show the student where to look.
        error = str(unavailable)
        result = {"text": None, "sources": [_as_source(n, chunk) for n, chunk in enumerate(chunks[:5], 1)]}

    with connect() as conn:
        saved = conn.execute(
            f"""INSERT INTO questions AS q (user_id, subject_id, topic_id, question, answer, sources, chat_id)
                VALUES (%s, %s, %s, %s, %s, %s, coalesce(%s, currval('questions_id_seq'))) RETURNING {COLUMNS}, chat_id""",
            (user["id"], subject_id, topic_id, body.question, result["text"], Jsonb(result["sources"]), body.chat_id),
        ).fetchone()
    return {**saved, "error": error}


@router.get("/subjects/{subject_id}/chats")
def my_chats(subject_id: int, user=Depends(current_user)):
    """This person's own conversations in a subject, named after their first question."""
    with connect() as conn:
        get_subject(conn, user, subject_id)
        return conn.execute(
            """SELECT chat_id AS id, (array_agg(question ORDER BY id))[1] AS title, count(*) AS questions,
                      max(created_at) AS last_used, bool_or(correction IS NOT NULL) AS corrected
               FROM questions WHERE subject_id = %s AND user_id = %s AND NOT cleared
               GROUP BY chat_id ORDER BY max(id) DESC LIMIT 50""",
            (subject_id, user["id"]),
        ).fetchall()


@router.get("/subjects/{subject_id}/chats/{chat_id}")
def open_chat(subject_id: int, chat_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id)
        return _get_chat(conn, user, subject_id, chat_id)


@router.delete("/subjects/{subject_id}/chats/{chat_id}", status_code=204)
def clear_chat(subject_id: int, chat_id: int, user=Depends(current_user)):
    """Teachers still see the questions without names, and they still count towards the daily limit."""
    with connect() as conn:
        get_subject(conn, user, subject_id)
        _get_chat(conn, user, subject_id, chat_id)
        conn.execute("UPDATE questions SET cleared = true WHERE chat_id = %s AND user_id = %s", (chat_id, user["id"]))


@router.get("/subjects/{subject_id}/pinned")
def pinned_answers(subject_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id)
        return conn.execute(
            # A corrected answer replaces the AI's. The student's own feedback stays private.
            """SELECT id, question, CASE WHEN correction IS NULL THEN answer END AS answer, sources, correction
               FROM questions WHERE subject_id = %s AND pinned ORDER BY id DESC""",
            (subject_id,),
        ).fetchall()


@router.get("/subjects/{subject_id}/review")
def answers_to_review(subject_id: int, show: Literal["waiting", "rated", "all"] = "all", user=Depends(current_user)):
    """Students' questions without their names. `waiting` is marked not helpful and not yet reviewed."""
    with connect() as conn:
        get_subject(conn, user, subject_id, teach=True)
        return conn.execute(
            f"""SELECT {COLUMNS} FROM questions q JOIN users u ON u.id = q.user_id
                WHERE subject_id = %(subject)s AND u.role = 'student'
                  AND CASE %(show)s WHEN 'waiting' THEN q.helpful IS FALSE AND q.corrected_by IS NULL
                                    WHEN 'rated' THEN q.helpful IS NOT NULL ELSE true END
                ORDER BY CASE WHEN %(show)s <> 'all' THEN q.rated_at END DESC NULLS LAST, q.id DESC LIMIT 100""",
            {"subject": subject_id, "show": show},
        ).fetchall()


@router.get("/subjects/{subject_id}/feedback")
def my_feedback(subject_id: int, user=Depends(current_user)):
    """The answers this person rated, newest first."""
    with connect() as conn:
        get_subject(conn, user, subject_id)
        return conn.execute(
            f"""SELECT {COLUMNS} FROM questions q WHERE subject_id = %s AND user_id = %s AND helpful IS NOT NULL AND NOT cleared
                ORDER BY rated_at DESC NULLS LAST LIMIT 100""",
            (subject_id, user["id"]),
        ).fetchall()


@router.put("/questions/{question_id}/feedback", status_code=204)
def give_feedback(question_id: int, body: Feedback, user=Depends(current_user)):
    with connect() as conn:
        changed = conn.execute(
            "UPDATE questions SET helpful = %s, comment = %s, rated_at = now() WHERE id = %s AND user_id = %s",
            (body.helpful, (body.comment or "").strip() or None, question_id, user["id"]),
        ).rowcount
    if not changed:
        raise HTTPException(404, "Not found.")


@router.put("/questions/{question_id}/correction", status_code=204)
def correct_answer(question_id: int, body: Correction, user=Depends(current_user)):
    correction = (body.correction or "").strip() or None
    with connect() as conn:
        question = conn.execute("SELECT * FROM questions WHERE id = %s", (question_id,)).fetchone()
        subject = get_subject(conn, user, question and question["subject_id"], teach=True)
        if body.pinned and not (correction or question["answer"]):
            raise HTTPException(422, "Write an answer before pinning this question.")
        conn.execute(
            "UPDATE questions SET correction = %s, corrected_by = %s, pinned = %s WHERE id = %s",
            (correction, user["id"], body.pinned, question_id),
        )
        if correction and correction != question["correction"] and not question["cleared"]:
            notify(
                conn,
                [question["user_id"]],
                f"Your teacher answered your question in {subject['name']}.",
                f"/subject/{subject['id']}/ask?chat={question['chat_id']}",
            )
        audit(conn, user, f"Reviewed an answer in {subject['name']}")


def _get_chat(conn, user: dict, subject_id: int, chat_id: int) -> list[dict]:
    chat = conn.execute(
        f"""SELECT {COLUMNS} FROM questions q
            WHERE chat_id = %s AND subject_id = %s AND user_id = %s AND NOT cleared ORDER BY id""",
        (chat_id, subject_id, user["id"]),
    ).fetchall()
    if not chat:
        raise HTTPException(404, "This chat was not found.")
    return chat


def _as_source(number: int, chunk: dict) -> dict:
    return {
        "number": number,
        "document_id": chunk["document_id"],
        "title": chunk["title"],
        "page": chunk["page"],
        "quotes": [" ".join(chunk["content"].split())],
    }
