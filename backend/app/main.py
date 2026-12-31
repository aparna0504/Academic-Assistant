from contextlib import asynccontextmanager
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import accounts, activity, analytics, assistant, auth, courses, documents, quizzes
from .db import create_tables

load_dotenv(Path(__file__).parent.parent / ".env")


@asynccontextmanager
async def lifespan(_: FastAPI):
    documents.UPLOADS.mkdir(exist_ok=True)
    create_tables()
    documents.process_missing()
    yield


app = FastAPI(title="Academic Assistant", lifespan=lifespan)
# Lets the app also run in a browser on this computer.
app.add_middleware(
    CORSMiddleware, allow_origins=["http://localhost:8081"], allow_methods=["*"], allow_headers=["*"]
)
for module in (auth, accounts, activity, courses, documents, assistant, quizzes, analytics):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"ok": True}


@app.exception_handler(psycopg.errors.UniqueViolation)
def already_exists(*_):
    return JSONResponse({"detail": "That already exists."}, 409)


@app.exception_handler(psycopg.errors.ForeignKeyViolation)
def still_in_use(*_):
    return JSONResponse({"detail": "That can't be done, because other records depend on it."}, 409)
