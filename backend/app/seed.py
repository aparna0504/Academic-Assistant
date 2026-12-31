"""Fills an empty system with demo courses and one account per role.

Run automatically by start.sh. The passwords are made up here and saved in backend/demo_accounts.json.
"""
import json
import secrets
from pathlib import Path

from .auth import hash_password
from .catalogue import add_missing
from .db import connect, create_tables

ACCOUNTS = Path(__file__).parent.parent / "demo_accounts.json"
SUBJECTS = {
    "Database Management Systems": [
        "Introduction to DBMS", "Keys", "Normalisation", "Transactions", "Concurrency control", "Indexing",
    ],
    "Operating Systems": ["Processes", "CPU scheduling", "Deadlocks", "Memory management"],
}
SEMESTER_3 = ["Artificial Intelligence", "Machine Learning Techniques", "Internet of Things", "Cyber Forensics"]
WORDS = "river mango tiger lotus cloud amber pepper coral maple silver banyan monsoon".split()


def seed() -> None:
    create_tables()
    with connect() as conn:
        if conn.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            return
        course = conn.execute("INSERT INTO courses (name, semesters) VALUES ('MCA', 4) RETURNING id").fetchone()["id"]
        accounts, ids = [], {}
        for role in ("student", "faculty", "hod", "admin"):
            email = f"{role}@college.test"
            password = f"{secrets.choice(WORDS)}-{secrets.choice(WORDS)}-{secrets.randbelow(9000) + 1000}"
            accounts.append({"role": role, "email": email, "password": password})
            ids[role] = conn.execute(
                """INSERT INTO users (name, email, password_hash, role, course_id, semester)
                   VALUES (%s, %s, %s, %s, %s, %s) RETURNING id""",
                (
                    f"Demo {'HOD' if role == 'hod' else role.capitalize()}", email, hash_password(password), role,
                    course if role in ("student", "hod") else None, 1 if role == "student" else None,
                ),
            ).fetchone()["id"]
        for number, (name, topics) in enumerate(SUBJECTS.items()):
            subject = conn.execute(
                "INSERT INTO subjects (course_id, semester, name) VALUES (%s, 1, %s) RETURNING id", (course, name)
            ).fetchone()["id"]
            conn.execute("INSERT INTO teaching VALUES (%s, %s)", (subject, ids["faculty"]))
            for topic in topics:
                conn.execute("INSERT INTO topics (subject_id, name) VALUES (%s, %s)", (subject, topic))
            if number == 0:
                # Notes uploaded before subjects existed.
                conn.execute(
                    "UPDATE documents SET subject_id = %s, uploaded_by = %s WHERE subject_id IS NULL", (subject, ids["faculty"])
                )
        for name in SEMESTER_3:
            conn.execute(
                """WITH s AS (INSERT INTO subjects (course_id, semester, name) VALUES (%s, 3, %s) RETURNING id)
                   INSERT INTO teaching SELECT id, %s FROM s""",
                (course, name, ids["faculty"]),
            )
        add_missing(conn)
        conn.execute("UPDATE settings SET college_domain = 'college.test'")
        conn.execute("UPDATE users SET register_number = 'MCA001' WHERE id = %s", (ids["student"],))
        ACCOUNTS.write_text(json.dumps(accounts, indent=2) + "\n")
    print(f"Demo accounts created. Their passwords are in {ACCOUNTS}")


if __name__ == "__main__":
    seed()
