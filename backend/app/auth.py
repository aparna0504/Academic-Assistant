"""Logging in, and who may see which subject."""
import hashlib
import hmac
import os
import secrets
import time
from collections import defaultdict

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from .db import connect

router = APIRouter()

MAX_FAILURES = 8
FAILURE_WINDOW = 10 * 60  # seconds
_failures: dict[str, list[float]] = defaultdict(list)


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    return f"{salt.hex()}:{hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1).hex()}"


def password_matches(password: str, stored: str) -> bool:
    return hmac.compare_digest(hash_password(password, bytes.fromhex(stored.split(":")[0])), stored)


_NOBODY = hash_password(secrets.token_hex())


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(authorization: str = Header("")) -> dict:
    with connect() as conn:
        user = conn.execute(
            """SELECT u.id, u.name, u.email, u.role, u.course_id, u.semester, c.name AS course
               FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN courses c ON c.id = u.course_id
               WHERE s.token_hash = %s AND s.expires_at > now() AND u.active""",
            (_token_hash(authorization.removeprefix("Bearer ")),),
        ).fetchone()
    if not user:
        raise HTTPException(401, "Please log in again.")
    return user


def require(*roles: str):
    """Use as `user=Depends(require("admin"))`."""

    def check(user=Depends(current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(403, "Your account can't do this.")
        return user

    return check


def visible_subjects(conn, user: dict) -> list[dict]:
    """The subjects this person may open. `teaches` marks the ones they may change."""
    return conn.execute(
        """SELECT s.id, s.name, s.semester, s.course_id, c.name AS course, t.user_id IS NOT NULL AS teaches
           FROM subjects s JOIN courses c ON c.id = s.course_id
           LEFT JOIN teaching t ON t.subject_id = s.id AND t.user_id = %(id)s
           WHERE %(role)s = 'admin'
              OR t.user_id IS NOT NULL
              OR (%(role)s = 'hod' AND s.course_id = %(course_id)s)
              OR (%(role)s = 'student' AND s.course_id = %(course_id)s AND s.semester = %(semester)s)
           ORDER BY c.name, s.semester, s.name""",
        user,
    ).fetchall()


def get_subject(conn, user: dict, subject_id: int | None, teach: bool = False, staff: bool = False) -> dict:
    """The subject, if this person may open it (or teaches it, or is staff who can see it)."""
    subject = next((s for s in visible_subjects(conn, user) if s["id"] == subject_id), None)
    if not subject:
        raise HTTPException(404, "Not found.")
    if (teach and not subject["teaches"]) or (staff and user["role"] == "student"):
        raise HTTPException(403, "Your account can't do this.")
    return subject


def college_domain(conn) -> str | None:
    return conn.execute("SELECT college_domain FROM settings").fetchone()["college_domain"]


def check_college_email(conn, email: str) -> None:
    """Only the college's own email addresses can have accounts."""
    domain = college_domain(conn)
    if domain and not email.strip().lower().endswith(f"@{domain}"):
        raise HTTPException(422, f"Use a college email address, ending in @{domain}.")


@router.get("/college")
def college():
    """Open to everyone, so the login screen can say which email addresses work."""
    with connect() as conn:
        return {"domain": college_domain(conn)}


class Login(BaseModel):
    email: str
    password: str


class NewPassword(BaseModel):
    current: str
    new: str = Field(min_length=8, max_length=200)


@router.post("/login")
def login(body: Login):
    email = body.email.strip().lower()
    recent = [t for t in _failures[email] if t > time.time() - FAILURE_WINDOW]
    _failures[email] = recent
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, "Too many wrong passwords. Try again in 10 minutes.")

    with connect() as conn:
        check_college_email(conn, email)
        user = conn.execute(
            "SELECT id, password_hash, approved FROM users WHERE email = %s AND (active OR NOT approved)", (email,)
        ).fetchone()
        # Check a password even for unknown emails, so timing doesn't reveal who has an account.
        if not password_matches(body.password, user["password_hash"] if user else _NOBODY) or not user:
            recent.append(time.time())
            raise HTTPException(401, "Wrong email or password.")
        _failures.pop(email, None)
        if not user["approved"]:
            raise HTTPException(403, "The administrator hasn't approved your account yet.")
        token = secrets.token_urlsafe(32)
        conn.execute("DELETE FROM sessions WHERE expires_at < now()")
        conn.execute(
            "INSERT INTO sessions VALUES (%s, %s, now() + interval '30 days')", (_token_hash(token), user["id"])
        )
    return {"token": token}


@router.post("/logout", status_code=204)
def logout(authorization: str = Header("")):
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = %s", (_token_hash(authorization.removeprefix("Bearer ")),))


@router.get("/me")
def me(user=Depends(current_user)):
    return user


@router.put("/me/password", status_code=204)
def change_password(body: NewPassword, user=Depends(current_user), authorization: str = Header("")):
    with connect() as conn:
        stored = conn.execute("SELECT password_hash FROM users WHERE id = %s", (user["id"],)).fetchone()
        if not password_matches(body.current, stored["password_hash"]):
            raise HTTPException(422, "The current password is wrong.")
        conn.execute("UPDATE users SET password_hash = %s WHERE id = %s", (hash_password(body.new), user["id"]))
        # Log out everywhere else.
        conn.execute(
            "DELETE FROM sessions WHERE user_id = %s AND token_hash <> %s",
            (user["id"], _token_hash(authorization.removeprefix("Bearer "))),
        )
