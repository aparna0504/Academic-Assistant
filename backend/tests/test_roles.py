"""The whole college, one role at a time. Claude is replaced by a stand-in."""
import io
import re
import zipfile
from types import SimpleNamespace

import pymupdf
import pytest

from app import answer, quiz_ai
from app.auth import hash_password
from app.catalogue import SYLLABUS, add_missing
from app.claude import AIUnavailable
from app.db import connect
from app.documents import process_missing
from app.search import delete_chunks, has_chunks

PASSWORD = "a-test-password"
MCQ = {"question": "Which form removes transitive dependencies?", "options": ["1NF", "3NF"], "answer": "3NF", "marks": 1}
SHORT = {"question": "What is a key?", "answer": "It identifies a row.", "marks": 4}


def pdf(text="Normalisation removes redundancy from tables."):
    doc = pymupdf.open()
    doc.new_page().insert_text((72, 72), text)
    return doc.tobytes()


class College:
    """Sends requests as one of the people below: college.student("GET", "/subjects")."""

    def __init__(self, client):
        self.client = client
        with connect() as conn:
            course = conn.execute("INSERT INTO courses (name, semesters) VALUES ('MCA', 4) RETURNING id").fetchone()["id"]
            other = conn.execute("INSERT INTO courses (name, semesters) VALUES ('MBA', 4) RETURNING id").fetchone()["id"]
            for name, role, course_id, semester in [
                ("student", "student", course, 1), ("classmate", "student", course, 1), ("senior", "student", course, 3),
                ("faculty", "faculty", None, None), ("other_faculty", "faculty", None, None),
                ("hod", "hod", course, None), ("other_hod", "hod", other, None), ("admin", "admin", None, None),
            ]:
                conn.execute(
                    "INSERT INTO users (name, email, password_hash, role, course_id, semester) VALUES (%s,%s,%s,%s,%s,%s)",
                    (name, f"{name}@x.test", hash_password(PASSWORD), role, course_id, semester),
                )
            faculty = conn.execute("SELECT id FROM users WHERE name = 'faculty'").fetchone()["id"]
        self.course, self.other_course = course, other
        self.tokens = {}
        self.subject = self.admin("POST", "/subjects", json={"course_id": course, "semester": 1, "name": "DBMS"})["id"]
        self.admin("PUT", f"/subjects/{self.subject}/teachers", json={"user_ids": [faculty]})
        self.url = f"/subjects/{self.subject}"
        self.topic = self.faculty("POST", f"{self.url}/topics", json={"name": "Normalisation"})["id"]

    def __getattr__(self, who):
        def send(method, path, expect=None, **kwargs):
            if who not in self.tokens:
                login = self.client.post("/api/login", json={"email": f"{who}@x.test", "password": PASSWORD})
                self.tokens[who] = login.json()["token"]
            response = self.client.request(
                method, f"/api{path}", headers={"Authorization": f"Bearer {self.tokens[who]}"}, **kwargs
            )
            assert response.status_code == expect if expect else response.is_success, response.text
            if response.content and response.headers["content-type"] == "application/json":
                return response.json()
            return response.content

        return send

    def upload(self, data=None, **form):
        return self.faculty("POST", f"{self.url}/documents", files={"file": ("notes.pdf", data or pdf())}, data={"title": "notes", **form})

    def notes(self):
        document = self.upload()["id"]
        self.hod("PUT", f"/documents/{document}/decision", json={"approve": True})
        return document

    def exam(self, *questions):
        quiz = self.faculty("POST", f"{self.url}/quizzes", json={"title": "Test 1", "minutes": 30})["id"]
        for question in questions:
            self.faculty("POST", f"/quizzes/{quiz}/questions", json={**question, "topic_id": self.topic})
        return quiz


@pytest.fixture
def college(client, monkeypatch):
    def no_claude(*_, **__):
        raise AIUnavailable("No AI in tests.")

    monkeypatch.setattr(answer, "ask_claude", no_claude)
    monkeypatch.setattr(quiz_ai, "ask_claude_for_json", no_claude)
    return College(client)


PUBLIC = {
    ("post", "/api/login"), ("post", "/api/logout"), ("get", "/api/health"),
    ("get", "/api/courses"), ("post", "/api/register"), ("post", "/api/forgot-password"), ("get", "/api/college"),
}


def test_nothing_works_without_logging_in(client):
    for path, methods in client.get("/openapi.json").json()["paths"].items():
        for method in methods:
            if (method, path) in PUBLIC:
                continue
            response = client.request(method, re.sub(r"{\w+}", "1", path))
            assert response.status_code == 401, (method, path)


def test_wrong_passwords_are_limited(college):
    wrong = {"email": "student@x.test", "password": "nope"}
    codes = [college.client.post("/api/login", json=wrong).status_code for _ in range(9)]
    assert codes == [401] * 8 + [429]


def test_each_role_sees_its_own_subjects(college):
    for who, count in dict(student=1, senior=0, faculty=1, other_faculty=0, hod=1, other_hod=0, admin=1).items():
        assert len(getattr(college, who)("GET", "/subjects")) == count, who
    college.senior("GET", college.url, expect=404)
    college.senior("PUT", "/me/class", json={"course_id": college.course, "semester": 1})
    college.senior("GET", college.url)


def test_only_the_right_role_can_manage(college):
    for who in ("student", "faculty", "hod"):
        send = getattr(college, who)
        send("GET", "/users", expect=403)
        send("GET", "/reports", expect=403)
        send("PUT", "/settings", expect=403, json={"hod_approves_notes": False, "daily_question_limit": 5})
        send("POST", "/courses", expect=403, json={"name": "BCA", "semesters": 6})
    for who in ("student", "faculty", "admin"):
        getattr(college, who)("GET", "/department", expect=403)
    college.student("GET", f"{college.url}/performance", expect=403)
    college.student("GET", f"{college.url}/review", expect=403)
    college.hod("POST", f"{college.url}/topics", expect=403, json={"name": "Keys"})
    college.admin("POST", "/courses", expect=409, json={"name": "MCA", "semesters": 4})
    college.admin("DELETE", f"/courses/{college.course}", expect=409)


def test_blocking_an_account_logs_it_out(college):
    college.student("GET", "/me")
    user = next(u for u in college.admin("GET", "/users") if u["name"] == "student")
    college.admin("PATCH", f"/users/{user['id']}", json={"active": False})
    college.student("GET", "/me", expect=401)


def test_a_new_student_registers_and_is_approved(college):
    new = {"name": "new", "email": "New@x.test", "password": PASSWORD, "register_number": "mca101", "course_id": college.course, "semester": 1}
    register = lambda **change: college.client.post("/api/register", json={**new, **change}).status_code
    login = lambda: college.client.post("/api/login", json={"email": "new@x.test", "password": PASSWORD}).status_code
    assert register(semester=9) == 422
    assert register(register_number="") == 422
    assert register(role="admin") == 204  # the role is ignored
    assert register() == 409
    assert register(email="else@x.test", register_number="MCA101 ") == 409, "the register number is taken"
    assert login() == 403
    assert "New student login request" in college.admin("GET", "/notifications")[0]["message"]
    user = next(u for u in college.admin("GET", "/users") if u["email"] == "new@x.test")
    assert (user["role"], user["register_number"]) == ("student", "MCA101")
    college.admin("PATCH", f"/users/{user['id']}", json={"active": True})
    assert len(college.new("GET", "/subjects")) == 1
    college.admin("DELETE", f"/users/{user['id']}", expect=409)  # no longer a new registration
    college.admin("PATCH", f"/users/{user['id']}", json={"active": False})
    assert login() == 401

    assert register(email="other@x.test", register_number="MCA102") == 204
    user = next(u for u in college.admin("GET", "/users") if u["email"] == "other@x.test")
    college.admin("DELETE", f"/users/{user['id']}")


def test_only_college_email_addresses_have_accounts(college):
    settings = {"hod_approves_notes": True, "daily_question_limit": 30}
    college.admin("PUT", "/settings", expect=422, json={**settings, "college_domain": "other.edu"})  # would lock the admin out
    college.admin("PUT", "/settings", json={**settings, "college_domain": " X.test "})
    assert college.client.get("/api/college").json() == {"domain": "x.test"}
    assert college.admin("GET", "/settings")["college_domain"] == "x.test"
    college.admin("PUT", "/settings", json=settings)  # left out: unchanged
    assert college.client.get("/api/college").json() == {"domain": "x.test"}

    new = {"name": "Riya", "email": "riya@gmail.com", "password": PASSWORD, "register_number": "MCA201", "course_id": college.course, "semester": 2}
    assert college.client.post("/api/register", json=new).status_code == 422
    assert college.client.post("/api/login", json={"email": "riya@gmail.com", "password": PASSWORD}).status_code == 422

    # A student who can't register is added by the administrator, with a register number and semester.
    student = {**new, "role": "student"}
    college.admin("POST", "/users", expect=422, json=student)
    college.admin("POST", "/users", expect=422, json={**student, "email": "riya@x.test", "semester": None})
    college.admin("POST", "/users", expect=409, json={**student, "email": "student@x.test"})
    college.admin("POST", "/users", json={**student, "email": "Riya@x.test"})
    college.admin("POST", "/users", expect=409, json={**student, "email": "riya2@x.test"})  # same register number
    added = next(u for u in college.admin("GET", "/users") if u["email"] == "riya@x.test")
    assert (added["register_number"], added["semester"], added["approved"]) == ("MCA201", 2, True)
    token = college.client.post("/api/login", json={"email": "riya@x.test", "password": PASSWORD}).json()["token"]
    me = college.client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert (me["course"], me["semester"]) == ("MCA", 2)

    # A request from an address that is no longer the college's can only be rejected.
    with connect() as conn:
        conn.execute(
            """INSERT INTO users (name, email, password_hash, role, active, approved)
               VALUES ('old', 'old@old.test', 'x', 'student', false, false)"""
        )
    old = next(u for u in college.admin("GET", "/users") if u["email"] == "old@old.test")
    college.admin("PATCH", f"/users/{old['id']}", expect=422, json={"active": True})
    college.admin("DELETE", f"/users/{old['id']}")


def test_forgotten_password_reaches_the_administrator_once(college):
    for email in ("student@x.test", "student@x.test", "nobody@x.test"):
        assert college.client.post("/api/forgot-password", json={"email": email}).status_code == 204
    assert len(college.admin("GET", "/notifications")) == 1


def test_editing_profiles_courses_and_subjects(college):
    college.student("PUT", "/me", json={"name": "Asha"})
    assert college.student("GET", "/me")["name"] == "Asha"
    college.student("PUT", "/me", expect=422, json={"name": "  "})
    course = {"name": "MCA (2 years)", "semesters": 2}
    college.faculty("PUT", f"/courses/{college.course}", expect=403, json=course)
    college.admin("PUT", f"/courses/{college.course}", expect=409, json=course)  # the senior is in semester 3
    college.admin("PUT", f"/courses/{college.course}", json={**course, "semesters": 3})
    college.admin("PUT", college.url, json={"course_id": college.course, "semester": 3, "name": "Databases"})
    assert college.senior("GET", "/subjects")[0]["name"] == "Databases"


def test_notes_need_approval_before_students_see_them(college):
    document = college.upload()["id"]
    assert college.student("GET", f"{college.url}/documents") == []
    college.student("GET", f"/documents/{document}/file", expect=404)
    college.faculty("PUT", f"/documents/{document}/decision", expect=403, json={"approve": True})
    college.other_hod("PUT", f"/documents/{document}/decision", expect=404, json={"approve": True})
    college.hod("PUT", f"/documents/{document}/decision", json={"approve": True})
    assert college.student("GET", f"/documents/{document}/file").startswith(b"%PDF")
    assert college.student("GET", "/notifications")[0]["message"] == "New in DBMS: notes"
    college.senior("GET", f"/documents/{document}/file", expect=404)


def test_only_the_newest_approved_version_is_used(college):
    first = college.notes()
    versions = [college.upload(replaces_id=first)["id"] for _ in range(2)]
    for version in versions:
        college.hod("PUT", f"/documents/{version}/decision", json={"approve": True})
    newest = college.student("GET", f"{college.url}/documents")
    assert [(d["id"], d["version"]) for d in newest] == [(versions[1], 3)]

    history = f"/documents/{versions[1]}/versions"
    college.student("GET", history, expect=403)
    assert [v["id"] for v in college.faculty("GET", history)] == [versions[0], first]
    college.hod("PUT", f"/documents/{first}/restore", expect=403)
    college.faculty("PUT", f"/documents/{first}/restore")
    assert [d["id"] for d in college.student("GET", f"{college.url}/documents")] == [first]
    answer = college.student("POST", f"{college.url}/ask", json={"question": "What does normalisation remove?"})
    assert {source["document_id"] for source in answer["sources"]} == {first}

    college.faculty("DELETE", f"/documents/{first}")
    college.faculty("GET", f"/documents/{versions[0]}", expect=404)
    college.student("POST", f"{college.url}/ask", expect=409, json={"question": "What does normalisation remove?"})


def test_missing_documents_are_processed_again(college):
    document = college.notes()
    delete_chunks(document)
    assert not has_chunks(document)
    process_missing()
    assert has_chunks(document)


def test_documents_keep_their_details(college):
    college.upload(title="Module 1 notes", description="Search and agents", module=1)
    document = college.faculty("GET", f"{college.url}/documents")[0]
    assert (document["title"], document["description"], document["module"]) == ("Module 1 notes", "Search and agents", 1)
    assert (document["kind"], document["version"], document["status"]) == ("notes", 1, "pending")


def test_word_files_become_pdfs(college):
    word = io.BytesIO()
    with zipfile.ZipFile(word, "w") as z:
        z.writestr("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/_rels/document.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')
        z.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Deadlocks wait in a circle.</w:t></w:r></w:p></w:body></w:document>')
    document = college.upload(word.getvalue())["id"]
    assert college.faculty("GET", f"/documents/{document}/file").startswith(b"%PDF")
    bad = {"file": ("bad.docx", b"PK not really a zip")}
    college.faculty("POST", f"{college.url}/documents", expect=422, files=bad, data={"title": "bad"})


def test_question_feedback_and_correction(college):
    college.student("POST", f"{college.url}/ask", expect=409, json={"question": "What is normalisation?"})
    document = college.notes()
    asked = college.student("POST", f"{college.url}/ask", json={"question": "What is normalisation?"})
    assert asked["answer"] is None and asked["error"]
    assert (asked["sources"][0]["document_id"], asked["sources"][0]["page"]) == (document, 1)
    assert college.classmate("GET", f"{college.url}/chats") == []
    college.classmate("PUT", f"/questions/{asked['id']}/feedback", expect=404, json={"helpful": True})
    waiting = f"{college.url}/review?show=waiting"
    assert college.faculty("GET", waiting) == []
    college.student("PUT", f"/questions/{asked['id']}/feedback", json={"helpful": False, "comment": "No example."})
    assert college.faculty("GET", waiting)[0]["comment"] == "No example."
    assert [f["comment"] for f in college.student("GET", f"{college.url}/feedback")] == ["No example."]
    assert college.classmate("GET", f"{college.url}/feedback") == []
    college.other_faculty("PUT", f"/questions/{asked['id']}/correction", expect=404, json={"correction": "x", "pinned": True})
    college.faculty("PUT", f"/questions/{asked['id']}/correction", json={"correction": "Splitting tables.", "pinned": True})
    pinned = college.classmate("GET", f"{college.url}/pinned")[0]
    assert pinned["correction"] == "Splitting tables." and "comment" not in pinned
    assert college.faculty("GET", waiting) == []
    assert len(college.faculty("GET", f"{college.url}/review?show=rated")) == 1


def test_follow_up_questions_and_clearing_a_chat(college, monkeypatch):
    college.notes()
    sent = []

    def claude(system, content, config, history):
        sent.append(history)
        citation = SimpleNamespace(document_index=0, cited_text="Normalisation removes redundancy")
        return SimpleNamespace(content=[SimpleNamespace(type="text", text="It removes redundancy.", citations=[citation])])

    monkeypatch.setattr(answer, "ask_claude", claude)
    ask = f"{college.url}/ask"
    chat = college.student("POST", ask, json={"question": "What is normalisation?"})["chat_id"]
    follow_up = {"question": "Give an example of it", "chat_id": chat}
    assert college.student("POST", ask, json=follow_up)["chat_id"] == chat
    assert sent == [[], [
        {"role": "user", "content": "What is normalisation?"}, {"role": "assistant", "content": "It removes redundancy."},
    ]]
    college.classmate("POST", ask, expect=404, json=follow_up)

    other = college.student("POST", ask, json={"question": "What is a key?"})["chat_id"]
    chats = college.student("GET", f"{college.url}/chats")
    assert [(c["id"], c["title"], c["questions"]) for c in chats] == [(other, "What is a key?", 1), (chat, "What is normalisation?", 2)]
    college.classmate("DELETE", f"{college.url}/chats/{chat}", expect=404)
    college.student("DELETE", f"{college.url}/chats/{chat}")
    college.student("GET", f"{college.url}/chats/{chat}", expect=404)
    assert [c["id"] for c in college.student("GET", f"{college.url}/chats")] == [other]
    assert len(college.faculty("GET", f"{college.url}/review")) == 3


def test_exam_from_draft_to_result(college, monkeypatch):
    quiz = college.exam(MCQ, SHORT)
    college.student("GET", f"/quizzes/{quiz}", expect=404)
    college.student("POST", f"/quizzes/{quiz}/start", expect=404)
    college.faculty("PUT", f"/quizzes/{quiz}/status", json={"status": "published"})
    college.faculty("POST", f"/quizzes/{quiz}/questions", expect=409, json=MCQ)
    college.student("GET", f"/quizzes/{quiz}", expect=403)  # that page has the answers

    attempt = college.student("POST", f"/quizzes/{quiz}/start")["id"]
    assert college.student("POST", f"/quizzes/{quiz}/start")["id"] == attempt
    college.classmate("GET", f"/attempts/{attempt}", expect=404)
    paper = college.student("GET", f"/attempts/{attempt}")
    assert {q["answer"] for q in paper["questions"]} == {None} and 1790 < paper["seconds_left"] <= 1800
    mcq, short = (q["id"] for q in paper["questions"])
    college.student("PUT", f"/attempts/{attempt}/answers/{mcq}", json={"response": "3NF"})
    college.student("PUT", f"/attempts/{attempt}/answers/{short}", json={"response": "It finds a row."})
    college.student("POST", f"/attempts/{attempt}/submit")
    college.student("PUT", f"/attempts/{attempt}/answers/{mcq}", expect=409, json={"response": "1NF"})

    # Multiple choice is marked at once. The AI is off, so the short answer waits. Answers stay hidden until the exam closes.
    result = college.student("GET", f"/attempts/{attempt}")
    assert (result["score"], result["marked"]) == (1, 1) and not result["show_answers"]
    assert {(q["score"], q["answer"]) for q in result["questions"]} == {(None, None)}
    listed = college.student("GET", "/me/quizzes")
    assert listed == college.student("GET", f"{college.url}/quizzes")
    assert [listed[0][k] for k in ("questions", "total", "score", "marked")] == [2, 5, 1, 1]
    waiting = college.classmate("GET", "/me/quizzes")[0]
    assert (waiting["attempt_id"], waiting["score"]) == (None, None)
    college.faculty("GET", "/me/quizzes", expect=403)
    assert college.student("GET", "/me/progress")["results"] == []
    monkeypatch.setattr(
        quiz_ai, "ask_claude_for_json", lambda *_: {"items": [{"id": short, "score": 9, "feedback": "Good."}]}
    )
    college.faculty("PUT", f"/quizzes/{quiz}/status", json={"status": "closed"})
    result = college.student("GET", f"/attempts/{attempt}")
    assert (result["score"], result["total"]) == (5, 5)  # never more than the marks available
    assert result["questions"][0]["answer"] == "3NF"
    college.classmate("POST", f"/quizzes/{quiz}/start", expect=409)

    assert college.student("GET", "/me/progress")["subjects"][0]["percent"] == 100
    performance = college.faculty("GET", f"{college.url}/performance")
    assert performance["exams"][0]["percent"] == 100 and performance["topics"][0]["percent"] == 100
    assert college.hod("GET", "/department")["subjects"][0]["percent"] == 100
    assert college.admin("GET", "/reports")["totals"]["quizzes_taken"] == 1


def test_faculty_mark_short_answers(college, monkeypatch):
    quiz = college.exam(MCQ, SHORT)
    college.faculty("PUT", f"/quizzes/{quiz}/status", json={"status": "published"})
    attempt = college.student("POST", f"/quizzes/{quiz}/start")["id"]
    mcq, short = (q["id"] for q in college.student("GET", f"/attempts/{attempt}")["questions"])
    mark = f"/quizzes/{quiz}/attempts/{attempt}/answers/{short}/mark"
    college.faculty("PUT", mark, expect=404, json={"score": 2})  # not handed in yet
    college.student("PUT", f"/attempts/{attempt}/answers/{short}", json={"response": "It finds a row."})
    college.student("POST", f"/attempts/{attempt}/submit")

    # The AI is off, so the short answer waits for the teacher.
    marking = college.faculty("GET", f"/quizzes/{quiz}/marking")
    [row] = marking["attempts"]
    assert (row["name"], row["score"], row["total"], row["waiting"]) == ("student", 0, 5, 1)
    assert [(a["response"], a["answer"], a["score"]) for a in row["answers"]] == [("It finds a row.", "It identifies a row.", None)]
    for who, refused in (("student", 403), ("other_faculty", 404)):  # another teacher can't see the subject at all
        getattr(college, who)("GET", f"/quizzes/{quiz}/marking", expect=refused)
        getattr(college, who)("PUT", mark, expect=refused, json={"score": 2})
    college.faculty("PUT", mark, expect=422, json={"score": 5})  # out of 4
    college.faculty("PUT", mark, expect=422, json={"score": 1.3})
    college.faculty("PUT", f"/quizzes/{quiz}/attempts/{attempt}/answers/{mcq}/mark", expect=422, json={"score": 1})
    college.faculty("PUT", mark, json={"score": 2.5, "feedback": "Say what makes it unique."})

    # The AI never marks over the teacher, and the student sees who marked it once the exam closes.
    monkeypatch.setattr(quiz_ai, "ask_claude_for_json", lambda *_: {"items": [{"id": short, "score": 4, "feedback": "AI"}]})
    college.faculty("PUT", f"/quizzes/{quiz}/status", json={"status": "closed"})
    result = college.student("GET", f"/attempts/{attempt}")
    assert result["score"] == 2.5  # the multiple-choice question was left blank
    assert (result["questions"][1]["feedback"], result["questions"][1]["teacher_marked"]) == ("Say what makes it unique.", True)
    college.faculty("PUT", mark, json={"score": 4})
    assert college.student("GET", f"/attempts/{attempt}")["score"] == 4
    assert college.student("GET", "/notifications")[0]["message"] == "Your teacher marked your answer in Test 1"
    row = college.faculty("GET", f"/quizzes/{quiz}/marking")["attempts"][0]
    assert (row["waiting"], row["answers"][0]["marked_by"]) == (0, "faculty")


def test_ai_questions_are_approved_one_by_one(college, monkeypatch):
    document = college.upload(module=2)["id"]
    college.hod("PUT", f"/documents/{document}/decision", json={"approve": True})
    college.notes()
    requests = []

    def claude(system, content, *_):
        requests.append(content)
        return {"items": [{**MCQ, "type": "mcq", "question": f"Question {n}?"} for n in (1, 2)]}

    monkeypatch.setattr(quiz_ai, "ask_claude_for_json", claude)
    new = {"title": "Unit test", "minutes": 10, "mcq": 2}
    college.faculty("POST", f"{college.url}/quizzes", expect=503, json={**new, "module": 1})
    quiz = college.faculty("POST", f"{college.url}/quizzes", json={**new, "module": 2})["id"]
    assert len(requests) == 1 and requests[0].count("removes redundancy") == 1, "only the chosen module's notes are used"

    first, second = (q["id"] for q in college.faculty("GET", f"/quizzes/{quiz}")["questions"])
    publish = {"json": {"status": "published"}}
    college.faculty("PUT", f"/quizzes/{quiz}/questions/{first}/decision", json={"approve": True})
    college.faculty("PUT", f"/quizzes/{quiz}/status", expect=422, **publish)
    college.student("PUT", f"/quizzes/{quiz}/questions/{second}/decision", expect=404, json={"approve": True})
    college.faculty("PUT", f"/quizzes/{quiz}/questions/{second}/decision", json={"approve": False})
    college.faculty("PUT", f"/quizzes/{quiz}/status", **publish)
    attempt = college.student("POST", f"/quizzes/{quiz}/start")["id"]
    assert [q["question"] for q in college.student("GET", f"/attempts/{attempt}")["questions"]] == ["Question 1?"]


def test_time_running_out_hands_in_the_exam(college):
    quiz = college.exam(MCQ, MCQ)
    college.faculty("PUT", f"/quizzes/{quiz}/status", json={"status": "published"})
    attempt = college.student("POST", f"/quizzes/{quiz}/start")["id"]
    first = college.student("GET", f"/attempts/{attempt}")["questions"][0]["id"]
    college.student("PUT", f"/attempts/{attempt}/answers/{first}", json={"response": "3NF"})
    with connect() as conn:
        conn.execute("UPDATE attempts SET deadline = now() - interval '1 second'")
    college.student("PUT", f"/attempts/{attempt}/answers/{first}", expect=409, json={"response": "1NF"})
    assert college.student("GET", f"/attempts/{attempt}")["submitted"]
    college.faculty("PUT", f"/quizzes/{quiz}/status", json={"status": "closed"})
    result = college.student("GET", f"/attempts/{attempt}")
    assert (result["score"], result["total"]) == (1, 2)


def test_practice_quiz_is_private_and_limited(college, monkeypatch):
    college.notes()
    wanted = {"title": "Practice", "minutes": 10, "mcq": 2}
    college.student("POST", f"{college.url}/quizzes", expect=503, json=wanted)
    good = {**MCQ, "type": "mcq", "topic": "Normalisation"}
    written = {"items": [good, {**good, "answer": "not an option"}]}
    monkeypatch.setattr(quiz_ai, "ask_claude_for_json", lambda *_: written)
    college.admin("PUT", "/settings", json={"hod_approves_notes": True, "daily_question_limit": 1})
    quiz = college.student("POST", f"{college.url}/quizzes", json={**wanted, "topic_ids": [college.topic]})["id"]
    college.student("POST", f"{college.url}/quizzes", expect=429, json=wanted)
    college.classmate("POST", f"/quizzes/{quiz}/start", expect=404)
    college.faculty("GET", f"/quizzes/{quiz}", expect=404)
    attempt = college.student("POST", f"/quizzes/{quiz}/start")["id"]
    college.student("POST", f"/attempts/{attempt}/submit")
    result = college.student("GET", f"/attempts/{attempt}")
    assert len(result["questions"]) == 1 and result["show_answers"] and result["score"] == 0
    assert college.student("GET", "/me/progress")["subjects"][0]["topics"][0]["weak"]


def test_today_lists_only_what_is_waiting(college):
    def tasks(who):
        return [(t["title"], t["link"]) for t in who("GET", "/me/today")["tasks"]]

    page = f"/subject/{college.subject}"
    assert college.student("GET", "/me/today") == {"chat": None, "tasks": []}
    assert tasks(college.faculty) == tasks(college.hod) == []

    document = college.upload()["id"]
    assert tasks(college.hod) == [("1 file to approve", f"{page}/material")]
    assert tasks(college.faculty) == []  # teachers can't approve their own material
    college.hod("PUT", f"/documents/{document}/decision", json={"approve": True})
    assert tasks(college.hod) == []

    quiz = college.exam()
    question = college.student("POST", f"{college.url}/ask", json={"question": "What is a primary key?"})
    college.student("PUT", f"/questions/{question['id']}/feedback", json={"helpful": False})
    assert tasks(college.faculty) == [("1 answer to review", f"{page}/review"), ("Finish Test 1", f"/quiz/{quiz}")]
    chat = college.student("GET", "/me/today")["chat"]
    assert chat["title"] == "What is a primary key?" and chat["subject"]
    assert college.student("GET", "/me/today")["tasks"] == []

    college.faculty("PUT", f"/questions/{question['id']}/correction", json={"correction": "It identifies a row.", "pinned": False})
    assert tasks(college.faculty) == [("Finish Test 1", f"/quiz/{quiz}")]

    college.client.post("/api/register", json={
        "name": "new", "email": "new@x.test", "password": PASSWORD, "register_number": "MCA101", "course_id": college.course, "semester": 1,
    })
    assert ("1 new student to approve", "/people") in tasks(college.admin)


def test_one_alert_is_marked_read(college):
    college.notes()
    college.notes()
    first, second = college.student("GET", "/notifications")
    college.classmate("POST", f"/notifications/{first['id']}/read")  # not theirs, so nothing changes
    assert not any(n["read"] for n in college.student("GET", "/notifications"))
    college.student("POST", f"/notifications/{first['id']}/read")
    assert [n["read"] for n in college.student("GET", "/notifications")] == [True, False]


def test_adding_the_syllabus_keeps_what_is_there(college):
    with connect() as conn:
        conn.execute("INSERT INTO courses (name, semesters) VALUES ('bca', 4)")
        assert add_missing(conn) > 200
        assert add_missing(conn) == 0
    courses = {c["name"]: c["semesters"] for c in college.admin("GET", "/courses")}
    assert courses["bca"] == 6 and "BCA" not in courses and courses["BTech Computer Science"] == 8
    names = {s["name"] for s in college.admin("GET", "/subjects") if s["course"] == "MCA"}
    assert {"DBMS", "Cyber Forensics"} <= names and "Main Project" not in names


def test_everyone_can_read_the_syllabus(college):
    with connect() as conn:
        add_missing(conn)
    schemes = {s["course"]: s for s in college.student("GET", "/syllabus")}
    assert set(schemes) == set(SYLLABUS)
    first, second = schemes["MCA"]["semesters"][:2]
    assert all(e["subject_id"] for e in first if e["is_subject"])  # this student's own class
    assert not any(e["subject_id"] for e in second)
    for scheme in schemes.values():
        assert all(link.startswith("https://") for _, link in scheme["links"])
        for entries in scheme["semesters"]:
            names = [e["name"] for e in entries]
            assert names and len(names) == len(set(names))
