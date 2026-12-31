"""Student registration, forgotten passwords and profiles."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .activity import audit, notify_admins
from .auth import check_college_email, current_user, hash_password, require
from .courses import Email, Name, RegisterNumber, check_register_number, check_semester
from .db import connect

router = APIRouter()


class Registration(BaseModel):
    name: str = Name
    email: str = Email
    password: str = Field(min_length=8, max_length=200)
    register_number: str = RegisterNumber
    course_id: int
    semester: int


class ClassChoice(BaseModel):
    course_id: int
    semester: int


class ForgottenPassword(BaseModel):
    email: str = Email


class Profile(BaseModel):
    name: str = Name


@router.post("/register", status_code=204)
def register(body: Registration):
    """A new student asks for an account with their college email. The administrator checks each one before it works."""
    email = body.email.lower()
    number = body.register_number.strip().upper()
    with connect() as conn:
        check_college_email(conn, email)
        check_semester(conn, body.course_id, body.semester)
        check_register_number(conn, number)
        added = conn.execute(
            """INSERT INTO users (name, email, password_hash, role, course_id, semester, register_number, active, approved)
               VALUES (%s, %s, %s, 'student', %s, %s, %s, false, false) ON CONFLICT (email) DO NOTHING""",
            (body.name.strip(), email, hash_password(body.password), body.course_id, body.semester, number),
        ).rowcount
        if not added:
            raise HTTPException(409, "There is already an account with this email.")
        notify_admins(
            conn, f"New student login request: {body.name.strip()} ({email}), register number {number}. Approve or reject it in People.", "/people"
        )


@router.post("/forgot-password", status_code=204)
def forgot_password(body: ForgottenPassword):
    """Asks the administrators for a new password. The reply never reveals whether the account exists."""
    with connect() as conn:
        user = conn.execute("SELECT name, email FROM users WHERE email = %s AND active", (body.email.lower(),)).fetchone()
        if not user:
            return
        message = f"{user['name']} ({user['email']}) forgot their password. Check who is asking, then reset it."
        # Asking again doesn't send more alerts until the last one has been read.
        if not conn.execute("SELECT 1 FROM notifications WHERE message = %s AND NOT read LIMIT 1", (message,)).fetchone():
            notify_admins(conn, message, "/people")


@router.put("/me", status_code=204)
def edit_profile(body: Profile, user=Depends(current_user)):
    with connect() as conn:
        conn.execute("UPDATE users SET name = %s WHERE id = %s", (body.name.strip(), user["id"]))
        audit(conn, user, f"Changed their name from {user['name']} to {body.name.strip()}")


@router.put("/me/class", status_code=204)
def choose_class(body: ClassChoice, user=Depends(require("student"))):
    with connect() as conn:
        check_semester(conn, body.course_id, body.semester)
        conn.execute(
            "UPDATE users SET course_id = %s, semester = %s WHERE id = %s", (body.course_id, body.semester, user["id"])
        )
