"""What is waiting today, student progress, class performance, department overview and system reports."""
from fastapi import APIRouter, Depends

from .auth import current_user, get_subject, require, visible_subjects
from .db import connect
from .quizzes import settle

router = APIRouter()

WEAK_BELOW = 50  # percent

# Exams only count once they are closed, because scores by topic would give away answers.
TOPICS = """
    SELECT t.id, t.name, t.subject_id,
           (SELECT count(*) FROM questions q JOIN users u ON u.id = q.user_id
            WHERE q.topic_id = t.id AND u.role = 'student' AND (%(user)s::int IS NULL OR q.user_id = %(user)s)) AS asked,
           (SELECT round(100 * sum(r.score) / sum(q.marks))::int
            FROM responses r JOIN quiz_questions q ON q.id = r.question_id JOIN attempts a ON a.id = r.attempt_id
            JOIN quizzes z ON z.id = a.quiz_id
            WHERE q.topic_id = t.id AND r.score IS NOT NULL AND (z.practice OR z.status = 'closed')
              AND (%(user)s::int IS NULL OR a.user_id = %(user)s)) AS percent
    FROM topics t WHERE t.subject_id = ANY(%(subjects)s) ORDER BY percent NULLS LAST, asked DESC, t.id
"""

# One row per fully marked attempt.
RESULTS = """
    SELECT a.id, a.user_id, a.submitted_at, z.id AS quiz_id, z.title, z.practice, z.subject_id,
           sum(r.score)::float AS score, sum(q.marks)::int AS total,
           round(100 * sum(r.score) / sum(q.marks))::int AS percent
    FROM attempts a JOIN quizzes z ON z.id = a.quiz_id
    JOIN responses r ON r.attempt_id = a.id JOIN quiz_questions q ON q.id = r.question_id
    WHERE a.submitted_at IS NOT NULL
    GROUP BY a.id, z.id HAVING bool_and(r.score IS NOT NULL)
"""


def _topics(conn, subjects: list[int], user_id: int | None = None) -> list[dict]:
    topics = conn.execute(TOPICS, {"subjects": subjects, "user": user_id}).fetchall()
    return [{**t, "weak": t["percent"] is not None and t["percent"] < WEAK_BELOW} for t in topics]


@router.get("/me/today")
def today(user=Depends(current_user)):
    """The home screen: this person's last chat, and jobs that are waiting for them."""
    with connect() as conn:
        subjects = visible_subjects(conn, user)
        chat = conn.execute(
            """SELECT q.chat_id AS id, q.subject_id, s.name AS subject,
                      (SELECT question FROM questions WHERE chat_id = q.chat_id ORDER BY id LIMIT 1) AS title
               FROM questions q JOIN subjects s ON s.id = q.subject_id
               WHERE q.user_id = %s AND q.subject_id = ANY(%s) AND NOT q.cleared ORDER BY q.id DESC LIMIT 1""",
            (user["id"], [s["id"] for s in subjects]),
        ).fetchone()
        return {"chat": chat, "tasks": [] if user["role"] == "student" else _tasks(conn, user, subjects)}


def _count(number: int, word: str) -> str:
    return f"{number} {word}{'' if number == 1 else 's'}"


def _tasks(conn, user: dict, subjects: list[dict]) -> list[dict]:
    tasks = []
    if user["role"] == "admin":
        waiting = conn.execute("SELECT count(*) AS count FROM users WHERE NOT approved").fetchone()["count"]
        if waiting:
            tasks.append({"kind": "student", "title": f"{_count(waiting, 'new student')} to approve", "detail": None, "link": "/people"})
    if user["role"] in ("hod", "admin"):
        pending = conn.execute(
            """SELECT s.id, s.name, count(*) AS count FROM documents d JOIN subjects s ON s.id = d.subject_id
               WHERE d.status = 'pending' AND s.id = ANY(%s) GROUP BY s.id ORDER BY s.name""",
            ([s["id"] for s in subjects],),
        )
        tasks += [
            {"kind": "material", "title": f"{_count(p['count'], 'file')} to approve", "detail": p["name"], "link": f"/subject/{p['id']}/material"}
            for p in pending
        ]
    teaches = [s["id"] for s in subjects if s["teaches"]]
    # The same answers as the "To review" list: marked not helpful and not yet reviewed.
    reviews = conn.execute(
        """SELECT s.id, s.name, count(*) AS count
           FROM questions q JOIN users u ON u.id = q.user_id JOIN subjects s ON s.id = q.subject_id
           WHERE s.id = ANY(%s) AND u.role = 'student' AND q.helpful IS FALSE AND q.corrected_by IS NULL
           GROUP BY s.id ORDER BY s.name""",
        (teaches,),
    )
    tasks += [
        {"kind": "review", "title": f"{_count(r['count'], 'answer')} to review", "detail": r["name"], "link": f"/subject/{r['id']}/review"}
        for r in reviews
    ]
    drafts = conn.execute(
        """SELECT z.id, z.title, s.name FROM quizzes z JOIN subjects s ON s.id = z.subject_id
           WHERE z.subject_id = ANY(%s) AND z.status = 'draft' AND NOT z.practice ORDER BY z.id DESC""",
        (teaches,),
    )
    tasks += [{"kind": "exam", "title": f"Finish {d['title']}", "detail": f"Draft exam · {d['name']}", "link": f"/quiz/{d['id']}"} for d in drafts]
    return tasks


@router.get("/me/progress")
def my_progress(user=Depends(require("student"))):
    with connect() as conn:
        settle(conn)
        subjects = conn.execute(
            f"""SELECT s.id, s.name, round(avg(r.percent))::int AS percent, count(*) AS quizzes
                FROM ({RESULTS}) r JOIN subjects s ON s.id = r.subject_id
                WHERE r.user_id = %s GROUP BY s.id ORDER BY s.name""",
            (user["id"],),
        ).fetchall()
        topics = _topics(conn, [s["id"] for s in subjects], user["id"])
        results = conn.execute(
            f"""SELECT id, title, practice, score, total, percent, submitted_at FROM ({RESULTS}) r
                WHERE user_id = %s ORDER BY submitted_at DESC LIMIT 20""",
            (user["id"],),
        ).fetchall()
    for subject in subjects:
        subject["topics"] = [t for t in topics if t["subject_id"] == subject["id"] and t["percent"] is not None]
    return {"subjects": subjects, "results": results}


@router.get("/subjects/{subject_id}/performance")
def class_performance(subject_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id, staff=True)
        settle(conn)
        return {
            "topics": _topics(conn, [subject_id]),
            "exams": conn.execute(
                f"""SELECT quiz_id AS id, title, count(*) AS taken, round(avg(percent))::int AS percent
                    FROM ({RESULTS}) r WHERE subject_id = %s AND NOT practice GROUP BY quiz_id, title ORDER BY quiz_id DESC""",
                (subject_id,),
            ).fetchall(),
            "students": conn.execute(
                f"""SELECT u.id, u.name, round(avg(r.percent))::int AS percent
                    FROM ({RESULTS}) r JOIN users u ON u.id = r.user_id
                    WHERE r.subject_id = %s AND NOT r.practice GROUP BY u.id ORDER BY percent, u.name""",
                (subject_id,),
            ).fetchall(),
        }


def _questions_per_day(conn, subjects: list[int]) -> list[dict]:
    return conn.execute(
        """SELECT d::date AS day, count(q.id) AS count
           FROM generate_series(current_date - 6, current_date, interval '1 day') d
           LEFT JOIN questions q ON q.created_at::date = d::date AND q.subject_id = ANY(%s)
           GROUP BY d ORDER BY d""",
        (subjects,),
    ).fetchall()


@router.get("/department")
def department(user=Depends(require("hod"))):
    with connect() as conn:
        settle(conn)
        subjects = conn.execute(
            f"""SELECT s.id, s.name, s.semester,
                       (SELECT count(*) FROM documents d WHERE d.subject_id = s.id AND d.status = 'approved') AS documents,
                       (SELECT count(*) FROM documents d WHERE d.subject_id = s.id AND d.status = 'pending') AS pending,
                       (SELECT count(*) FROM questions q WHERE q.subject_id = s.id) AS questions,
                       (SELECT round(avg(percent))::int FROM ({RESULTS}) r WHERE r.subject_id = s.id AND NOT practice) AS percent
                FROM subjects s WHERE s.course_id = %s ORDER BY s.semester, s.name""",
            (user["course_id"],),
        ).fetchall()
        ids = [s["id"] for s in subjects]
        return {
            "subjects": subjects,
            "days": _questions_per_day(conn, ids),
            "faculty": conn.execute(
                """SELECT u.id, u.name,
                          (SELECT count(*) FROM documents d WHERE d.uploaded_by = u.id AND d.subject_id = ANY(%(s)s)) AS uploads,
                          (SELECT count(*) FROM quizzes z WHERE z.created_by = u.id AND z.subject_id = ANY(%(s)s)) AS quizzes,
                          (SELECT count(*) FROM questions q WHERE q.corrected_by = u.id AND q.subject_id = ANY(%(s)s)) AS reviews
                   FROM users u WHERE EXISTS (SELECT 1 FROM teaching t WHERE t.user_id = u.id AND t.subject_id = ANY(%(s)s))
                   ORDER BY u.name""",
                {"s": ids},
            ).fetchall(),
        }


@router.get("/reports")
def reports(_=Depends(require("admin"))):
    with connect() as conn:
        subjects = [s["id"] for s in conn.execute("SELECT id FROM subjects")]
        return {
            "totals": conn.execute(
                """SELECT (SELECT count(*) FROM users WHERE active AND role = 'student') AS students,
                          (SELECT count(*) FROM users WHERE active AND role IN ('faculty', 'hod')) AS teachers,
                          (SELECT count(*) FROM documents WHERE status = 'approved') AS documents,
                          (SELECT count(*) FROM questions) AS questions,
                          (SELECT count(*) FROM attempts WHERE submitted_at IS NOT NULL) AS quizzes_taken"""
            ).fetchone(),
            "days": _questions_per_day(conn, subjects),
            "log": conn.execute(
                """SELECT l.id, l.action, l.created_at, u.name FROM audit_log l LEFT JOIN users u ON u.id = l.user_id
                   ORDER BY l.id DESC LIMIT 100"""
            ).fetchall(),
        }
