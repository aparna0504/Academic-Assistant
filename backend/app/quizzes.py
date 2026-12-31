"""Practice quizzes made by students, and timed exams made and approved by faculty."""
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from .activity import audit, notify, notify_class
from .assistant import check_daily_limit
from .auth import current_user, get_subject, require, visible_subjects
from .claude import AIUnavailable
from .db import connect
from .quiz_ai import mark_short_answers, write_questions

router = APIRouter()


class NewQuiz(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    minutes: int = Field(ge=1, le=300)
    # With no questions asked for, faculty get an empty quiz to fill in themselves.
    mcq: int = Field(0, ge=0, le=20)
    short: int = Field(0, ge=0, le=10)
    module: int | None = Field(None, ge=1, le=12)
    topic_ids: list[int] = []
    paper_style: bool = False


class QuizQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    options: list[str] | None = Field(None, min_length=2, max_length=6)
    answer: str = Field(min_length=1, max_length=3000)
    marks: int = Field(ge=1, le=20)
    topic_id: int | None = None


class Decision(BaseModel):
    approve: bool


class Status(BaseModel):
    status: Literal["published", "closed"]


class Response(BaseModel):
    response: str = Field(max_length=5000)


class Mark(BaseModel):
    score: float = Field(ge=0, le=20, multiple_of=0.5)
    feedback: str = Field("", max_length=2000)


def settle(conn) -> None:
    """Hand in attempts whose time ran out, and mark everything that doesn't need the AI."""
    conn.execute("UPDATE attempts SET submitted_at = deadline WHERE submitted_at IS NULL AND deadline < now()")
    conn.execute(
        """UPDATE responses r SET score = CASE WHEN r.response = q.answer AND q.options IS NOT NULL THEN q.marks ELSE 0 END
           FROM quiz_questions q, attempts a
           WHERE q.id = r.question_id AND a.id = r.attempt_id AND a.submitted_at IS NOT NULL AND r.score IS NULL
             AND (q.options IS NOT NULL OR trim(r.response) = '')"""
    )


@router.get("/subjects/{subject_id}/quizzes")
def list_quizzes(subject_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id)
        return _list_quizzes(conn, user, [subject_id])


@router.get("/me/quizzes")
def my_quizzes(user=Depends(require("student"))):
    """The student's quizzes in every subject."""
    with connect() as conn:
        return _list_quizzes(conn, user, [s["id"] for s in visible_subjects(conn, user)])


@router.post("/subjects/{subject_id}/quizzes", status_code=201)
def create_quiz(subject_id: int, body: NewQuiz, user=Depends(current_user)):
    practice = user["role"] == "student"
    wants_ai = body.mcq + body.short > 0
    if practice and not wants_ai:
        raise HTTPException(422, "Choose how many questions you want.")
    with connect() as conn:
        subject = get_subject(conn, user, subject_id, teach=not practice)
        check_daily_limit(conn, user)
        topics = conn.execute(
            "SELECT id, name FROM topics WHERE subject_id = %s AND id = ANY(%s)", (subject_id, body.topic_ids)
        ).fetchall()

    questions = []
    if wants_ai:
        try:
            questions = write_questions(subject, body.module, topics, body.mcq, body.short, body.paper_style)
        except AIUnavailable as error:
            raise HTTPException(503, str(error))

    with connect() as conn:
        quiz = conn.execute(
            """INSERT INTO quizzes (subject_id, created_by, practice, title, minutes, status)
               VALUES (%s, %s, %s, %s, %s, %s) RETURNING id""",
            (subject_id, user["id"], practice, body.title.strip(), body.minutes, "published" if practice else "draft"),
        ).fetchone()
        for question in questions:
            # Faculty decide on each question before an exam is published.
            _add_question(conn, quiz["id"], question, approved=True if practice else None)
        if not practice:
            audit(conn, user, f"Created quiz {body.title} in {subject['name']}")
    return quiz


@router.get("/quizzes/{quiz_id}")
def open_quiz(quiz_id: int, user=Depends(current_user)):
    """The questions with their answers, for the faculty who teach the subject."""
    with connect() as conn:
        quiz, _ = _get_quiz(conn, user, quiz_id, teach=True)
        quiz["questions"] = conn.execute(
            "SELECT id, topic_id, question, options, answer, marks, approved FROM quiz_questions WHERE quiz_id = %s ORDER BY id", (quiz_id,)
        ).fetchall()
        return quiz


@router.post("/quizzes/{quiz_id}/questions", status_code=201)
def add_question(quiz_id: int, body: QuizQuestion, user=Depends(current_user)):
    with connect() as conn:
        _get_draft(conn, user, quiz_id, body)
        _add_question(conn, quiz_id, body.model_dump(), approved=True)


@router.put("/quizzes/{quiz_id}/questions/{question_id}", status_code=204)
def edit_question(quiz_id: int, question_id: int, body: QuizQuestion, user=Depends(current_user)):
    with connect() as conn:
        _get_draft(conn, user, quiz_id, body)
        conn.execute(
            """UPDATE quiz_questions SET topic_id = %s, question = %s, options = %s, answer = %s, marks = %s, approved = true
               WHERE id = %s AND quiz_id = %s""",
            (body.topic_id, body.question, body.options and Jsonb(body.options), body.answer, body.marks, question_id, quiz_id),
        )


@router.put("/quizzes/{quiz_id}/questions/{question_id}/decision", status_code=204)
def decide_question(quiz_id: int, question_id: int, body: Decision, user=Depends(current_user)):
    with connect() as conn:
        _get_draft(conn, user, quiz_id)
        conn.execute("UPDATE quiz_questions SET approved = %s WHERE id = %s AND quiz_id = %s", (body.approve, question_id, quiz_id))


@router.delete("/quizzes/{quiz_id}/questions/{question_id}", status_code=204)
def delete_question(quiz_id: int, question_id: int, user=Depends(current_user)):
    with connect() as conn:
        _get_draft(conn, user, quiz_id)
        conn.execute("DELETE FROM quiz_questions WHERE id = %s AND quiz_id = %s", (question_id, quiz_id))


@router.put("/quizzes/{quiz_id}/status", status_code=204)
def set_status(quiz_id: int, body: Status, background: BackgroundTasks, user=Depends(current_user)):
    """Publishing makes the approved questions available to students. Closing ends the exam and shows the answers."""
    with connect() as conn:
        quiz, subject = _get_quiz(conn, user, quiz_id, teach=True)
        if (quiz["status"], body.status) not in [("draft", "published"), ("published", "closed")]:
            raise HTTPException(409, f"This quiz is already {quiz['status']}.")
        link = f"/subject/{subject['id']}/quizzes"
        if body.status == "published":
            decisions = [q["approved"] for q in conn.execute("SELECT approved FROM quiz_questions WHERE quiz_id = %s", (quiz_id,))]
            if None in decisions:
                raise HTTPException(422, "Approve or reject every question first.")
            if True not in decisions:
                raise HTTPException(422, "Approve at least one question first.")
            conn.execute("DELETE FROM quiz_questions WHERE quiz_id = %s AND NOT approved", (quiz_id,))
            notify_class(conn, subject, f"New exam in {subject['name']}: {quiz['title']}", link)
        else:
            conn.execute("UPDATE attempts SET deadline = now() WHERE quiz_id = %s AND submitted_at IS NULL", (quiz_id,))
            takers = conn.execute("SELECT id, user_id FROM attempts WHERE quiz_id = %s", (quiz_id,)).fetchall()
            notify(conn, [t["user_id"] for t in takers], f"You can now check your answers: {quiz['title']}", link)
            background.add_task(_mark_all, [t["id"] for t in takers])
        conn.execute("UPDATE quizzes SET status = %s WHERE id = %s", (body.status, quiz_id))
        audit(conn, user, f"{body.status.capitalize()} quiz {quiz['title']} in {subject['name']}")


@router.delete("/quizzes/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: int, user=Depends(current_user)):
    with connect() as conn:
        _get_draft(conn, user, quiz_id)
        conn.execute("DELETE FROM quizzes WHERE id = %s", (quiz_id,))


@router.post("/quizzes/{quiz_id}/start")
def start_attempt(quiz_id: int, user=Depends(require("student"))):
    """Starts the clock, or returns the attempt already started."""
    with connect() as conn:
        quiz, _ = _get_quiz(conn, user, quiz_id)
        attempt = conn.execute("SELECT id FROM attempts WHERE quiz_id = %s AND user_id = %s", (quiz_id, user["id"])).fetchone()
        if attempt:
            return attempt
        if quiz["status"] != "published":
            raise HTTPException(409, "This exam is closed.")
        attempt = conn.execute(
            "INSERT INTO attempts (quiz_id, user_id, deadline) VALUES (%s, %s, now() + make_interval(mins => %s)) RETURNING id",
            (quiz_id, user["id"], quiz["minutes"]),
        ).fetchone()
        conn.execute(
            "INSERT INTO responses (attempt_id, question_id) SELECT %s, id FROM quiz_questions WHERE quiz_id = %s",
            (attempt["id"], quiz_id),
        )
        return attempt


@router.get("/attempts/{attempt_id}")
def open_attempt(attempt_id: int, user=Depends(current_user)):
    with connect() as conn:
        settle(conn)
        _get_attempt(conn, user, attempt_id)
    try:
        mark_short_answers(attempt_id)
    except AIUnavailable:
        pass  # shown as "not marked yet", and tried again next time

    with connect() as conn:
        attempt = _get_attempt(conn, user, attempt_id)
        submitted = attempt["submitted_at"] is not None
        # Students see their score at once. The answers stay hidden until the exam closes, so early finishers can't share them.
        show_answers = submitted and (attempt["practice"] or attempt["status"] == "closed")
        questions = conn.execute(
            """SELECT q.id, q.question, q.options, q.marks, r.response, r.score::float AS score, r.feedback, q.answer,
                      r.marked_by IS NOT NULL AS teacher_marked
               FROM responses r JOIN quiz_questions q ON q.id = r.question_id WHERE r.attempt_id = %s ORDER BY q.id""",
            (attempt_id,),
        ).fetchall()
    marked = [q for q in questions if q["score"] is not None]
    score = sum(q["score"] for q in marked) if marked else None
    if not show_answers:
        for question in questions:
            question.update(score=None, feedback=None, answer=None, teacher_marked=None)
    return {
        "id": attempt_id,
        "title": attempt["title"],
        "submitted": submitted,
        "show_answers": show_answers,
        "seconds_left": attempt["seconds_left"],
        "score": score,
        "marked": sum(q["marks"] for q in marked),  # short answers can take longer to mark
        "total": sum(q["marks"] for q in questions),
        "questions": questions,
    }


@router.put("/attempts/{attempt_id}/answers/{question_id}", status_code=204)
def save_answer(attempt_id: int, question_id: int, body: Response, user=Depends(current_user)):
    """Answers are saved as the student goes, so a lost connection or a closed app loses nothing."""
    with connect() as conn:
        _get_attempt(conn, user, attempt_id)
        saved = conn.execute(
            """UPDATE responses r SET response = %s FROM attempts a
               WHERE a.id = r.attempt_id AND a.id = %s AND r.question_id = %s
                 AND a.submitted_at IS NULL AND a.deadline > now()""",
            (body.response, attempt_id, question_id),
        ).rowcount
    if not saved:
        raise HTTPException(409, "Time is up, or this quiz was already handed in.")


@router.post("/attempts/{attempt_id}/submit", status_code=204)
def submit_attempt(attempt_id: int, user=Depends(current_user)):
    with connect() as conn:
        _get_attempt(conn, user, attempt_id)
        conn.execute("UPDATE attempts SET submitted_at = now() WHERE id = %s AND submitted_at IS NULL", (attempt_id,))


@router.get("/quizzes/{quiz_id}/marking")
def marking(quiz_id: int, user=Depends(current_user)):
    """Every handed-in attempt at an exam, with the short answers for the teacher to check or mark."""
    with connect() as conn:
        quiz, _ = _get_quiz(conn, user, quiz_id, teach=True)
        if quiz["practice"]:
            raise HTTPException(404, "Not found.")
        settle(conn)
        attempts = conn.execute(
            """SELECT a.id, u.name, u.register_number, a.submitted_at
               FROM attempts a JOIN users u ON u.id = a.user_id
               WHERE a.quiz_id = %s AND a.submitted_at IS NOT NULL ORDER BY u.name""",
            (quiz_id,),
        ).fetchall()
        answers = conn.execute(
            """SELECT r.attempt_id, q.id AS question_id, q.question, q.answer, q.marks, q.options IS NULL AS short,
                      r.response, r.score::float AS score, r.feedback, m.name AS marked_by
               FROM responses r JOIN quiz_questions q ON q.id = r.question_id LEFT JOIN users m ON m.id = r.marked_by
               JOIN attempts a ON a.id = r.attempt_id
               WHERE a.quiz_id = %s AND a.submitted_at IS NOT NULL ORDER BY q.id""",
            (quiz_id,),
        ).fetchall()
    for attempt in attempts:
        mine = [a for a in answers if a["attempt_id"] == attempt["id"]]
        marked = [a for a in mine if a["score"] is not None]
        attempt.update(
            score=sum(a["score"] for a in marked) if marked else None,
            total=sum(a["marks"] for a in mine),
            waiting=len(mine) - len(marked),
            answers=[a for a in mine if a["short"]],
        )
    return {"id": quiz_id, "title": quiz["title"], "status": quiz["status"], "attempts": attempts}


@router.put("/quizzes/{quiz_id}/attempts/{attempt_id}/answers/{question_id}/mark", status_code=204)
def set_mark(quiz_id: int, attempt_id: int, question_id: int, body: Mark, user=Depends(current_user)):
    """A teacher marks a short answer, or changes the AI's mark. The AI never marks over it."""
    with connect() as conn:
        quiz, subject = _get_quiz(conn, user, quiz_id, teach=True)
        found = conn.execute(
            """SELECT q.marks, q.options IS NULL AS short, a.user_id FROM responses r
               JOIN quiz_questions q ON q.id = r.question_id JOIN attempts a ON a.id = r.attempt_id
               WHERE r.attempt_id = %s AND r.question_id = %s AND a.quiz_id = %s AND a.submitted_at IS NOT NULL""",
            (attempt_id, question_id, quiz_id),
        ).fetchone()
        if quiz["practice"] or not found:
            raise HTTPException(404, "Not found.")
        if not found["short"]:
            raise HTTPException(422, "Multiple-choice answers are marked automatically.")
        if body.score > found["marks"]:
            raise HTTPException(422, f"This question is out of {found['marks']} marks.")
        conn.execute(
            "UPDATE responses SET score = %s, feedback = %s, marked_by = %s WHERE attempt_id = %s AND question_id = %s",
            (body.score, body.feedback.strip() or None, user["id"], attempt_id, question_id),
        )
        if quiz["status"] == "closed":
            notify(conn, [found["user_id"]], f"Your teacher marked your answer in {quiz['title']}", f"/attempt/{attempt_id}")


def _list_quizzes(conn, user: dict, subjects: list[int]) -> list[dict]:
    """Exams, the student's own practice quizzes, and this person's scores."""
    settle(conn)
    return conn.execute(
        """SELECT z.id, z.title, z.minutes, z.status, z.practice, z.subject_id, s.name AS subject, size.*,
                  a.id AS attempt_id, a.submitted_at, result.*
           FROM quizzes z JOIN subjects s ON s.id = z.subject_id
           LEFT JOIN attempts a ON a.quiz_id = z.id AND a.user_id = %(user)s
           CROSS JOIN LATERAL (SELECT count(*) AS questions, coalesce(sum(marks), 0)::int AS total
                               FROM quiz_questions WHERE quiz_id = z.id AND approved IS NOT FALSE) size
           CROSS JOIN LATERAL (SELECT sum(r.score)::float AS score, coalesce(sum(q.marks), 0)::int AS marked
                               FROM responses r JOIN quiz_questions q ON q.id = r.question_id
                               WHERE r.attempt_id = a.id AND r.score IS NOT NULL) result
           WHERE z.subject_id = ANY(%(subjects)s)
             AND CASE WHEN z.practice THEN z.created_by = %(user)s ELSE z.status <> 'draft' OR %(staff)s END
           ORDER BY z.id DESC""",
        {"user": user["id"], "subjects": subjects, "staff": user["role"] != "student"},
    ).fetchall()


def _add_question(conn, quiz_id: int, q: dict, approved: bool | None) -> None:
    conn.execute(
        """INSERT INTO quiz_questions (quiz_id, topic_id, question, options, answer, marks, approved)
           VALUES (%s, %s, %s, %s, %s, %s, %s)""",
        (quiz_id, q["topic_id"], q["question"], q["options"] and Jsonb(q["options"]), q["answer"], q["marks"], approved),
    )


def _get_quiz(conn, user: dict, quiz_id: int, teach: bool = False) -> tuple[dict, dict]:
    quiz = conn.execute("SELECT * FROM quizzes WHERE id = %s", (quiz_id,)).fetchone()
    hidden = not quiz or (quiz["practice"] and quiz["created_by"] != user["id"])
    if hidden or (user["role"] == "student" and quiz["status"] == "draft"):
        raise HTTPException(404, "Not found.")
    return quiz, get_subject(conn, user, quiz["subject_id"], teach=teach)


def _get_draft(conn, user: dict, quiz_id: int, question: QuizQuestion | None = None) -> None:
    quiz, subject = _get_quiz(conn, user, quiz_id, teach=True)
    if quiz["status"] != "draft":
        raise HTTPException(409, "A published quiz can't be changed.")
    if question and question.options is not None:
        if question.answer not in question.options or len(set(question.options)) < len(question.options):
            raise HTTPException(422, "Give different options, and choose the correct one.")
    if question and question.topic_id:
        if not conn.execute(
            "SELECT 1 FROM topics WHERE id = %s AND subject_id = %s", (question.topic_id, subject["id"])
        ).fetchone():
            raise HTTPException(422, "Choose a topic from this subject.")


def _get_attempt(conn, user: dict, attempt_id: int) -> dict:
    attempt = conn.execute(
        """SELECT a.*, z.title, z.practice, z.status,
                  greatest(0, extract(epoch FROM a.deadline - now()))::int AS seconds_left
           FROM attempts a JOIN quizzes z ON z.id = a.quiz_id WHERE a.id = %s AND a.user_id = %s""",
        (attempt_id, user["id"]),
    ).fetchone()
    if not attempt:
        raise HTTPException(404, "Not found.")
    return attempt


def _mark_all(attempt_ids: list[int]) -> None:
    try:
        with connect() as conn:
            settle(conn)
        for attempt_id in attempt_ids:
            mark_short_answers(attempt_id)
    except AIUnavailable:
        pass  # marked when each student opens their result
