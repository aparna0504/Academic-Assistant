"""Database connection and tables."""
import os

import psycopg
from psycopg.rows import dict_row

SCHEMA = """
-- People and courses ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS courses (
    id        serial PRIMARY KEY,
    name      text NOT NULL UNIQUE,
    semesters integer NOT NULL CHECK (semesters BETWEEN 1 AND 12)
);

CREATE TABLE IF NOT EXISTS users (
    id            serial PRIMARY KEY,
    name          text NOT NULL,
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role          text NOT NULL CHECK (role IN ('student', 'faculty', 'hod', 'admin')),
    course_id     integer REFERENCES courses,  -- a student's class, or the course an HOD heads
    semester      integer,
    active        boolean NOT NULL DEFAULT true
);

-- False for a student who registered and is waiting for the administrator.
ALTER TABLE users ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    user_id    integer NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
    id        serial PRIMARY KEY,
    course_id integer NOT NULL REFERENCES courses,
    semester  integer NOT NULL,
    name      text NOT NULL,
    UNIQUE (course_id, semester, name)
);

CREATE TABLE IF NOT EXISTS teaching (
    subject_id integer REFERENCES subjects ON DELETE CASCADE,
    user_id    integer REFERENCES users ON DELETE CASCADE,
    PRIMARY KEY (subject_id, user_id)
);

CREATE TABLE IF NOT EXISTS topics (
    id         serial PRIMARY KEY,
    subject_id integer NOT NULL REFERENCES subjects ON DELETE CASCADE,
    name       text NOT NULL,
    UNIQUE (subject_id, name)
);

-- Study material -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS documents (
    id          serial PRIMARY KEY,
    title       text NOT NULL,
    page_count  integer NOT NULL,
    uploaded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS subject_id  integer REFERENCES subjects,
    ADD COLUMN IF NOT EXISTS kind        text NOT NULL DEFAULT 'notes',    -- notes, syllabus, question_paper
    ADD COLUMN IF NOT EXISTS status      text NOT NULL DEFAULT 'approved', -- pending, approved, rejected, replaced
    ADD COLUMN IF NOT EXISTS version     integer NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS series      integer, -- the same for every version of a document
    ADD COLUMN IF NOT EXISTS module      integer, -- the syllabus module, or empty for the whole subject
    ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS uploaded_by integer REFERENCES users;
UPDATE documents SET series = id WHERE series IS NULL;

-- AI assistant ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS questions (
    id           serial PRIMARY KEY,
    user_id      integer NOT NULL REFERENCES users,
    subject_id   integer NOT NULL REFERENCES subjects,
    topic_id     integer REFERENCES topics ON DELETE SET NULL,
    question     text NOT NULL,
    answer       text,  -- empty when Claude was unavailable; sources are then the closest passages
    sources      jsonb NOT NULL,
    helpful      boolean,
    correction   text,
    corrected_by integer REFERENCES users,
    pinned       boolean NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS chat_id integer, -- the first question of the conversation
    ADD COLUMN IF NOT EXISTS cleared boolean NOT NULL DEFAULT false, -- removed from the person's own history
    ADD COLUMN IF NOT EXISTS comment  text, -- what the student said about the answer
    ADD COLUMN IF NOT EXISTS rated_at timestamptz;
UPDATE questions SET chat_id = id WHERE chat_id IS NULL;
CREATE INDEX IF NOT EXISTS questions_subject ON questions (subject_id, created_at);

-- Quizzes --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quizzes (
    id         serial PRIMARY KEY,
    subject_id integer NOT NULL REFERENCES subjects,
    created_by integer NOT NULL REFERENCES users,
    practice   boolean NOT NULL,       -- made by a student, for that student only
    title      text NOT NULL,
    minutes    integer NOT NULL CHECK (minutes BETWEEN 1 AND 300),
    status     text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quiz_questions (
    id       serial PRIMARY KEY,
    quiz_id  integer NOT NULL REFERENCES quizzes ON DELETE CASCADE,
    topic_id integer REFERENCES topics ON DELETE SET NULL,
    question text NOT NULL,
    options  jsonb,         -- a list of choices, or empty for a short-answer question
    answer   text NOT NULL, -- the correct choice, or a model answer
    marks    integer NOT NULL CHECK (marks BETWEEN 1 AND 20)
);

-- Questions written by the AI for an exam are empty until the faculty approve or reject them.
ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS approved boolean DEFAULT true;

CREATE TABLE IF NOT EXISTS attempts (
    id           serial PRIMARY KEY,
    quiz_id      integer NOT NULL REFERENCES quizzes ON DELETE CASCADE,
    user_id      integer NOT NULL REFERENCES users,
    deadline     timestamptz NOT NULL,
    submitted_at timestamptz,
    UNIQUE (quiz_id, user_id)
);

CREATE TABLE IF NOT EXISTS responses (
    attempt_id  integer REFERENCES attempts ON DELETE CASCADE,
    question_id integer REFERENCES quiz_questions ON DELETE CASCADE,
    response    text NOT NULL DEFAULT '',
    score       numeric(5, 1), -- empty until marked
    feedback    text,
    PRIMARY KEY (attempt_id, question_id)
);
-- The teacher who set or changed the mark. Empty when it was marked automatically or by the AI.
ALTER TABLE responses ADD COLUMN IF NOT EXISTS marked_by integer REFERENCES users ON DELETE SET NULL;

-- Alerts, settings and audit log ---------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id         serial PRIMARY KEY,
    user_id    integer NOT NULL REFERENCES users ON DELETE CASCADE,
    message    text NOT NULL,
    link       text,
    read       boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications (user_id, created_at);

CREATE TABLE IF NOT EXISTS audit_log (
    id         serial PRIMARY KEY,
    user_id    integer REFERENCES users,
    action     text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
    only_row             boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    hod_approves_notes   boolean NOT NULL DEFAULT true,
    daily_question_limit integer NOT NULL DEFAULT 30 CHECK (daily_question_limit BETWEEN 1 AND 1000)
);
INSERT INTO settings DEFAULT VALUES ON CONFLICT DO NOTHING;

-- Only the college's own email addresses can have accounts. Empty until there is an administrator,
-- then taken from the first one's email so existing accounts keep working.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS college_domain text;
UPDATE settings SET college_domain = (SELECT split_part(email, '@', 2) FROM users WHERE role = 'admin' ORDER BY id LIMIT 1)
WHERE college_domain IS NULL;

-- The number the college gives each student.
ALTER TABLE users ADD COLUMN IF NOT EXISTS register_number text;
CREATE UNIQUE INDEX IF NOT EXISTS users_register_number ON users (upper(register_number));
"""


def _url() -> str:
    return os.environ.get("DATABASE_URL", "postgresql://127.0.0.1:5433/academic_assistant")


def create_tables() -> None:
    with psycopg.connect(_url()) as conn:
        conn.execute(SCHEMA)


def connect() -> psycopg.Connection:
    """Use as `with connect() as conn:`. Commits on success, rolls back on error."""
    return psycopg.connect(_url(), row_factory=dict_row)
