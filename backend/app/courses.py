"""Courses, subjects, topics, user accounts and system settings."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .activity import audit, notify
from .auth import check_college_email, current_user, get_subject, hash_password, require, visible_subjects
from .catalogue import SYLLABUS
from .db import connect

router = APIRouter()
admin = require("admin")
Name = Field(min_length=1, max_length=120, pattern=r"\S")
Email = Field(pattern=r"^[^@\s]+@[^@\s]+$", max_length=200)
RegisterNumber = Field(min_length=1, max_length=30, pattern=r"^\s*[A-Za-z0-9/-]+\s*$")
Domain = Field(None, max_length=100, pattern=r"^\s*[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+\s*$")


class Course(BaseModel):
    name: str = Name
    semesters: int = Field(ge=1, le=12)


class Subject(BaseModel):
    course_id: int
    semester: int
    name: str = Name


class Topic(BaseModel):
    name: str = Name


class Teachers(BaseModel):
    user_ids: list[int]


class NewUser(BaseModel):
    name: str = Name
    email: str = Email
    password: str = Field(min_length=8, max_length=200)
    role: Literal["student", "faculty", "hod", "admin"]
    course_id: int | None = None
    semester: int | None = None
    register_number: str | None = Field(None, max_length=30, pattern=r"^\s*[A-Za-z0-9/-]+\s*$")  # students only


class UserChange(BaseModel):
    active: bool | None = None
    password: str | None = Field(None, min_length=8, max_length=200)


class Settings(BaseModel):
    hod_approves_notes: bool
    daily_question_limit: int = Field(ge=1, le=1000)
    college_domain: str | None = Domain  # left out: unchanged


def check_register_number(conn, number: str) -> None:
    if conn.execute("SELECT 1 FROM users WHERE upper(register_number) = %s", (number,)).fetchone():
        raise HTTPException(409, "There is already an account with this register number.")


def check_semester(conn, course_id: int, semester: int) -> None:
    course = conn.execute("SELECT semesters FROM courses WHERE id = %s", (course_id,)).fetchone()
    if not course or not 1 <= semester <= course["semesters"]:
        raise HTTPException(422, "Choose a course and semester from the list.")


@router.get("/courses")
def list_courses():
    """Open to everyone, because new students choose their course when they register."""
    with connect() as conn:
        return conn.execute("SELECT id, name, semesters FROM courses ORDER BY name").fetchall()


@router.post("/courses", status_code=201)
def add_course(body: Course, user=Depends(admin)):
    with connect() as conn:
        audit(conn, user, f"Added course {body.name}")
        return conn.execute(
            "INSERT INTO courses (name, semesters) VALUES (%s, %s) RETURNING id", (body.name.strip(), body.semesters)
        ).fetchone()


@router.put("/courses/{course_id}", status_code=204)
def edit_course(course_id: int, body: Course, user=Depends(admin)):
    with connect() as conn:
        used = conn.execute(
            """SELECT greatest((SELECT max(semester) FROM subjects WHERE course_id = %(id)s),
                               (SELECT max(semester) FROM users WHERE course_id = %(id)s)) AS semester""",
            {"id": course_id},
        ).fetchone()["semester"]
        if used and body.semesters < used:
            raise HTTPException(409, f"Semester {used} still has subjects or students.")
        conn.execute(
            "UPDATE courses SET name = %s, semesters = %s WHERE id = %s", (body.name.strip(), body.semesters, course_id)
        )
        audit(conn, user, f"Edited course {body.name}")


@router.delete("/courses/{course_id}", status_code=204)
def delete_course(course_id: int, user=Depends(admin)):
    with connect() as conn:
        row = conn.execute("DELETE FROM courses WHERE id = %s RETURNING name", (course_id,)).fetchone()
        if row:
            audit(conn, user, f"Deleted course {row['name']}")


@router.get("/subjects")
def list_subjects(user=Depends(current_user)):
    with connect() as conn:
        return visible_subjects(conn, user)


@router.get("/syllabus")
def read_syllabus(user=Depends(current_user)):
    """Every course's scheme. `subject_id` is set on the entries whose subject this person may open."""
    with connect() as conn:
        mine = {(s["course"].lower(), s["semester"], s["name"].lower()): s["id"] for s in visible_subjects(conn, user)}
    return [
        {
            "course": course,
            **scheme,
            "semesters": [
                [{**entry, "subject_id": mine.get((course.lower(), number, entry["name"].lower()))} for entry in entries]
                for number, entries in enumerate(scheme["semesters"], 1)
            ],
        }
        for course, scheme in SYLLABUS.items()
    ]


@router.get("/subjects/{subject_id}")
def open_subject(subject_id: int, user=Depends(current_user)):
    with connect() as conn:
        subject = get_subject(conn, user, subject_id)
        subject["teachers"] = conn.execute(
            "SELECT u.id, u.name FROM teaching t JOIN users u ON u.id = t.user_id WHERE t.subject_id = %s ORDER BY u.name",
            (subject_id,),
        ).fetchall()
        return subject


@router.post("/subjects", status_code=201)
def add_subject(body: Subject, user=Depends(admin)):
    with connect() as conn:
        check_semester(conn, body.course_id, body.semester)
        audit(conn, user, f"Added subject {body.name}")
        return conn.execute(
            "INSERT INTO subjects (course_id, semester, name) VALUES (%s, %s, %s) RETURNING id",
            (body.course_id, body.semester, body.name.strip()),
        ).fetchone()


@router.put("/subjects/{subject_id}", status_code=204)
def edit_subject(subject_id: int, body: Subject, user=Depends(admin)):
    with connect() as conn:
        check_semester(conn, body.course_id, body.semester)
        conn.execute(
            "UPDATE subjects SET course_id = %s, semester = %s, name = %s WHERE id = %s",
            (body.course_id, body.semester, body.name.strip(), subject_id),
        )
        audit(conn, user, f"Edited subject {body.name}")


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(subject_id: int, user=Depends(admin)):
    with connect() as conn:
        row = conn.execute("DELETE FROM subjects WHERE id = %s RETURNING name", (subject_id,)).fetchone()
        if row:
            audit(conn, user, f"Deleted subject {row['name']}")


@router.put("/subjects/{subject_id}/teachers", status_code=204)
def set_teachers(subject_id: int, body: Teachers, user=Depends(admin)):
    with connect() as conn:
        subject = get_subject(conn, user, subject_id)
        before = {r["user_id"] for r in conn.execute("SELECT user_id FROM teaching WHERE subject_id = %s", (subject_id,))}
        conn.execute("DELETE FROM teaching WHERE subject_id = %s", (subject_id,))
        rows = conn.execute(
            """INSERT INTO teaching SELECT %s, id FROM users
               WHERE id = ANY(%s) AND role IN ('faculty', 'hod') RETURNING user_id""",
            (subject_id, body.user_ids),
        ).fetchall()
        new = [r["user_id"] for r in rows if r["user_id"] not in before]
        notify(conn, new, f"You now teach {subject['name']}.", f"/subject/{subject_id}")
        audit(conn, user, f"Changed who teaches {subject['name']}")


@router.get("/subjects/{subject_id}/topics")
def list_topics(subject_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id)
        return conn.execute("SELECT id, name FROM topics WHERE subject_id = %s ORDER BY id", (subject_id,)).fetchall()


@router.post("/subjects/{subject_id}/topics", status_code=201)
def add_topic(subject_id: int, body: Topic, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id, teach=True)
        return conn.execute(
            "INSERT INTO topics (subject_id, name) VALUES (%s, %s) RETURNING id, name", (subject_id, body.name.strip())
        ).fetchone()


@router.delete("/subjects/{subject_id}/topics/{topic_id}", status_code=204)
def delete_topic(subject_id: int, topic_id: int, user=Depends(current_user)):
    with connect() as conn:
        get_subject(conn, user, subject_id, teach=True)
        conn.execute("DELETE FROM topics WHERE id = %s AND subject_id = %s", (topic_id, subject_id))


@router.get("/users")
def list_users(_=Depends(admin)):
    with connect() as conn:
        return conn.execute(
            """SELECT u.id, u.name, u.email, u.role, u.semester, u.register_number, u.active, u.approved, c.name AS course
               FROM users u LEFT JOIN courses c ON c.id = u.course_id ORDER BY u.role, u.name"""
        ).fetchall()


@router.post("/users", status_code=201)
def add_user(body: NewUser, user=Depends(admin)):
    student = body.role == "student"
    if body.role == "hod" and not body.course_id:
        raise HTTPException(422, "Choose the course this HOD heads.")
    if student and not (body.course_id and body.semester and body.register_number):
        raise HTTPException(422, "Give the student's register number, course and semester.")
    number = body.register_number.strip().upper() if student else None
    email = body.email.strip().lower()
    with connect() as conn:
        check_college_email(conn, email)
        if student:
            check_semester(conn, body.course_id, body.semester)
            check_register_number(conn, number)
        if conn.execute("SELECT 1 FROM users WHERE email = %s", (email,)).fetchone():
            raise HTTPException(409, "There is already an account with this email.")
        audit(conn, user, f"Added {body.role} account {email}")
        return conn.execute(
            """INSERT INTO users (name, email, password_hash, role, course_id, semester, register_number)
               VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id""",
            (body.name.strip(), email, hash_password(body.password), body.role, body.course_id,
             body.semester if student else None, number),
        ).fetchone()


@router.patch("/users/{user_id}", status_code=204)
def change_user(user_id: int, body: UserChange, user=Depends(admin)):
    if user_id == user["id"]:
        raise HTTPException(422, "You can't block or reset your own account here.")
    with connect() as conn:
        target = conn.execute("SELECT email FROM users WHERE id = %s", (user_id,)).fetchone()
        if not target:
            raise HTTPException(404, "Not found.")
        if body.active:
            check_college_email(conn, target["email"])
        if body.active is not None:
            # Unblocking a new registration is also how it gets approved.
            conn.execute(
                "UPDATE users SET active = %(active)s, approved = approved OR %(active)s WHERE id = %(id)s",
                {"active": body.active, "id": user_id},
            )
            audit(conn, user, f"{'Unblocked' if body.active else 'Blocked'} {target['email']}")
        if body.password:
            conn.execute("UPDATE users SET password_hash = %s WHERE id = %s", (hash_password(body.password), user_id))
            audit(conn, user, f"Reset the password of {target['email']}")
        conn.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))


@router.delete("/users/{user_id}", status_code=204)
def reject_registration(user_id: int, user=Depends(admin)):
    with connect() as conn:
        row = conn.execute("DELETE FROM users WHERE id = %s AND NOT approved RETURNING email", (user_id,)).fetchone()
        if not row:
            raise HTTPException(409, "Only new registrations can be rejected. Block this account instead.")
        audit(conn, user, f"Rejected the registration of {row['email']}")


@router.get("/settings")
def get_settings(_=Depends(admin)):
    with connect() as conn:
        return conn.execute("SELECT hod_approves_notes, daily_question_limit, college_domain FROM settings").fetchone()


@router.put("/settings", status_code=204)
def save_settings(body: Settings, user=Depends(admin)):
    domain = body.college_domain and body.college_domain.strip().lower()
    if domain and not user["email"].endswith(f"@{domain}"):
        raise HTTPException(422, f"Your own email doesn't end in @{domain}, so you would be locked out.")
    with connect() as conn:
        conn.execute(
            "UPDATE settings SET hod_approves_notes = %s, daily_question_limit = %s, college_domain = coalesce(%s, college_domain)",
            (body.hod_approves_notes, body.daily_question_limit, domain),
        )
        audit(conn, user, "Changed system settings")
