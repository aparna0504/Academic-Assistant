# Academic Assistant

One mobile app for a college. Students ask an AI assistant that answers only from their teachers' notes, with the PDF name and page number. They also read notes, take quizzes and exams, and see their weak topics. Faculty, HODs and administrators log in to the same app and see their own screens.

## Run it

1. One-time install on a Mac: `brew install python@3.13 postgresql@18 node`
2. Copy `backend/.env.example` to `backend/.env` and paste your Claude API key into it.
3. Run `./start.sh`. Press Ctrl+C to stop.
4. Open the app:
   - **On a phone:** install **Expo Go**, join the same Wi-Fi as this computer, and scan the QR code (Android: inside Expo Go; iPhone: with the Camera app).
   - **On this computer:** open http://localhost:8081
   - **In a simulator:** run `./start.sh --ios` (iPhone simulator, needs Xcode) or `./start.sh --android` (a running Android emulator). Expo installs Expo Go there the first time.

The first run adds a demo course and one account per role. Their emails and passwords are in `backend/demo_accounts.json`.

Only the college's own email addresses (`@college.test` for the demo) can register, log in or be added. The administrator sets the domain in System → Settings.

Without a Claude key, the assistant shows the closest passages instead of a written answer, and AI-written quizzes and AI marking of short answers are off. Faculty can still mark short answers themselves. Everything else works.

For a free AI that runs on this computer instead, set `AI_PROVIDER=ollama` in `backend/.env` (see `backend/.env.example`). It works, but its answers and questions are weaker than Claude's, so check AI-written questions before approving them.

The app uses plain HTTP while you develop, so use it on a Wi-Fi you trust. Put the backend behind HTTPS before real use.

## How short answers are marked

Multiple-choice answers are marked as soon as the student hands in. Each short-answer question has an answer key that the faculty write or approve. The AI marks the student's answer against that key and gives one or two sentences of feedback. In **Mark answers** (on the exam's page) faculty see every student's short answers next to the answer key, and can mark what the AI hasn't, or change its mark. The AI never marks over a teacher's mark, and the student sees "marked by your teacher".

## Who can do what

| Role | Can |
|---|---|
| Student | Register with their college email and register number (the administrator approves it), choose course and semester, read and download material, chat with the assistant and ask follow-up questions, reopen or clear earlier chats, rate answers, make practice quizzes, see every available quiz in one tab, take timed exams one question at a time, see their score as soon as they hand in, check answers once the exam closes, see score history and weak topics |
| Faculty | For the subjects they teach: upload material by module, replace it and restore earlier versions, manage topics, generate exams with AI and approve each question, write an answer key for each short-answer question, check the AI's marks and mark or re-mark short answers themselves (Mark answers), review students' feedback, correct and pin answers, see class performance |
| HOD | For their course: approve material, see subject performance, faculty activity and usage. Can also teach |
| Administrator | Approve or reject new students' requests, add students by hand (name, college email, register number, course, semester), manage other accounts, the college email domain, courses, subjects, who teaches what, and settings. See usage reports and the audit log |

## Where each module is

| Module | Backend (`backend/app/`) | App (`mobile/src/app/`) |
|---|---|---|
| User and course management | `auth.py`, `accounts.py`, `courses.py` | `../Login.js`, `(tabs)/index.js`, `(tabs)/people.js`, `(tabs)/account.js`, `courses.js`, `subject/[id]/edit.js`, `subject/[id]/teachers.js` |
| Document management | `documents.py`, `ingest.py` | `(tabs)/documents.js`, `subject/[id]/material.js`, `document/[id].js`, `../Material.js`, `../UploadForm.js`, `../SubjectPicker.js` |
| Ingestion and embedding | `ingest.py`, `search.py` | |
| AI doubt assistant | `assistant.py`, `answer.py`, `claude.py` | `subject/[id]/ask.js` |
| Answer feedback | `assistant.py` | `../Answer.js` (rating and comment), `subject/[id]/feedback.js`, `subject/[id]/review.js`, `subject/[id]/pinned.js` |
| Quiz generator | `quizzes.py`, `quiz_ai.py` | `(tabs)/quizzes.js`, `subject/[id]/quizzes.js`, `../Quizzes.js`, `quiz/[id].js` |
| Online assessment | `quizzes.py`, `quiz_ai.py` | `(tabs)/quizzes.js` (students), `start/[id].js` (instructions), `attempt/[id].js`, `marks/[id].js` (faculty marking), `../Quizzes.js` |
| Learning analytics | `analytics.py` | `(tabs)/progress.js`, `(tabs)/department.js`, `subject/[id]/performance.js` |
| Notifications | `activity.py` | `alerts.js`, `../alertKind.js` |
| Home screen | `analytics.py` (`/me/today`) | `(tabs)/index.js`, `pick.js` (choosing a subject), `../ClassCard.js`, `../SubjectArt.js` |
| Syllabus | `catalogue.py`, `courses.py` | `(tabs)/syllabus.js` |
| Administration and audit | `courses.py`, `activity.py`, `analytics.py` | `(tabs)/system.js` |

## The look of the app

Before login there is a welcome screen: **Get Started** registers a student and **Log In** is for everyone else.

**Home** has a search box, a green card with the first thing to do (the next exam, a draft to finish, files or students to approve), shortcuts, the last chat and the subjects. The bell at the top opens Alerts.

**Profile > Appearance** sets light, dark or the same as the phone, and is kept on that device. Both sets of colours are in `mobile/src/theme.js`. Styles are made with `themed(() => ({ ... }))` instead of `StyleSheet.create`, so that they follow the choice. Each subject's picture is a colour and an icon chosen from its name, in `mobile/src/SubjectArt.js`.

## How documents become searchable

This all happens on the backend when a file is uploaded, so phones do no processing:

1. `ingest.py` converts Word files to PDF, then reads the text of each page.
2. It cleans the text: repeated headers and footers, page numbers, odd characters and words split across lines.
3. It splits the text into chunks, one per section where the document has headings. Long sections are split further. Every chunk keeps its page number.
4. `search.py` turns each chunk into a vector with the pretrained model `BAAI/bge-small-en-v1.5`.
5. The vectors, text, page numbers and section names are stored in ChromaDB (`backend/.chroma`). PostgreSQL keeps everything else, such as titles, versions and approval.

A new version of a document is processed the same way, and the assistant then uses only that version. To process every document again, stop the app, delete `backend/.chroma` and start it.

Run the tests with `cd backend && .venv/bin/python -m pytest` while the app is running. They use their own database.
