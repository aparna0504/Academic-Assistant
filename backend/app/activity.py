"""Alerts for people, and the audit log."""
from fastapi import APIRouter, Depends

from .auth import current_user
from .db import connect

router = APIRouter()


def notify(conn, user_ids: list[int], message: str, link: str | None = None) -> None:
    with conn.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO notifications (user_id, message, link) VALUES (%s, %s, %s)",
            [(user_id, message, link) for user_id in user_ids],
        )


def notify_class(conn, subject: dict, message: str, link: str | None = None) -> None:
    """Tell every student whose class studies this subject."""
    students = conn.execute(
        "SELECT id FROM users WHERE role = 'student' AND active AND course_id = %s AND semester = %s",
        (subject["course_id"], subject["semester"]),
    )
    notify(conn, [s["id"] for s in students], message, link)


def notify_admins(conn, message: str, link: str) -> None:
    admins = conn.execute("SELECT id FROM users WHERE role = 'admin' AND active")
    notify(conn, [a["id"] for a in admins], message, link)


def audit(conn, user: dict, action: str) -> None:
    conn.execute("INSERT INTO audit_log (user_id, action) VALUES (%s, %s)", (user["id"], action))


@router.get("/notifications")
def list_notifications(user=Depends(current_user)):
    with connect() as conn:
        return conn.execute(
            "SELECT id, message, link, read, created_at FROM notifications WHERE user_id = %s ORDER BY id DESC LIMIT 50",
            (user["id"],),
        ).fetchall()


@router.post("/notifications/{notification_id}/read", status_code=204)
def mark_one_read(notification_id: int, user=Depends(current_user)):
    with connect() as conn:
        conn.execute("UPDATE notifications SET read = true WHERE id = %s AND user_id = %s", (notification_id, user["id"]))


@router.post("/notifications/read", status_code=204)
def mark_read(user=Depends(current_user)):
    with connect() as conn:
        conn.execute("UPDATE notifications SET read = true WHERE user_id = %s", (user["id"],))
