#!/bin/bash
# Starts the database, the backend and the app. Press Ctrl+C to stop everything.
# Open the app on a phone with the QR code, or on this computer at http://localhost:8081
set -e
cd "$(dirname "$0")"
export LC_ALL=en_US.UTF-8
PG=/opt/homebrew/opt/postgresql@18/bin

# A second copy would stop the first one's database when it exits.
if lsof -nP -iTCP:8000 -iTCP:8081 -sTCP:LISTEN > /dev/null; then
  echo "The app is already running."
  echo "To restart it, press Ctrl+C in the terminal where it is running, then run this again."
  exit 1
fi

if [ ! -d backend/.venv ]; then
  /opt/homebrew/bin/python3.13 -m venv backend/.venv
  backend/.venv/bin/pip install -r backend/requirements.txt
fi
[ -d mobile/node_modules ] || npm --prefix mobile install

if [ ! -d .pgdata ]; then
  "$PG/initdb" -D .pgdata -E UTF8 --no-locale -A trust > /dev/null
  # Only this computer can connect, on a port that won't clash with another PostgreSQL.
  printf "port = 5433\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\n" >> .pgdata/postgresql.conf
fi
"$PG/pg_ctl" -D .pgdata status > /dev/null || "$PG/pg_ctl" -D .pgdata -l .pgdata/server.log -w start > /dev/null
"$PG/psql" -h 127.0.0.1 -p 5433 -lqtA postgres | grep -q '^academic_assistant|' ||
  "$PG/createdb" -h 127.0.0.1 -p 5433 academic_assistant

# Adds a demo course and accounts the first time.
(cd backend && .venv/bin/python -m app.seed)

stop() {
  trap - EXIT INT TERM
  kill $(jobs -p) 2> /dev/null || true
  wait 2> /dev/null || true
  "$PG/pg_ctl" -D .pgdata -m fast stop > /dev/null || true
}
trap stop EXIT
trap 'exit 0' INT TERM

# The free local AI model (AI_PROVIDER=ollama in backend/.env) needs Ollama running.
if grep -q '^AI_PROVIDER=ollama' backend/.env 2> /dev/null && ! curl -sf http://127.0.0.1:11434/api/version > /dev/null; then
  if [ -x /opt/homebrew/bin/ollama ]; then
    OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=q8_0 /opt/homebrew/bin/ollama serve > .pgdata/ollama.log 2>&1 &
  else
    echo "AI_PROVIDER=ollama is set, but Ollama isn't installed. Run: brew install ollama"
  fi
fi

(cd backend && exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000) &
backend=$!
# 0.0.0.0 lets phones on the same Wi-Fi connect. Wait until the backend can answer them.
until curl -sf http://127.0.0.1:8000/api/health > /dev/null; do
  kill -0 $backend 2> /dev/null || { echo "The backend failed to start. See the error above."; exit 1; }
  sleep 0.3
done
(cd mobile && exec node_modules/.bin/expo start "$@")
