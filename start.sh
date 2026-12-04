#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if [[ -x "$ROOT_DIR/venv/bin/uvicorn" ]]; then
  UVICORN_BIN="$ROOT_DIR/venv/bin/uvicorn"
elif command -v uvicorn >/dev/null 2>&1; then
  UVICORN_BIN="$(command -v uvicorn)"
else
  echo "Error: uvicorn not found. Run 'python3 -m venv venv && venv/bin/pip install -r requirements.txt'." >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
  echo "Error: frontend/node_modules missing. Run 'cd frontend && npm install'." >&2
  exit 1
fi

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  trap - EXIT INT TERM
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
}

trap cleanup EXIT INT TERM

echo "Starting NIRVYX backend on http://127.0.0.1:8000 ..."
"$UVICORN_BIN" backend.app.main:app --reload --port 8000 &
BACKEND_PID=$!

echo "Starting NIRVYX frontend on http://localhost:5173 ..."
npm --prefix "$ROOT_DIR/frontend" run dev -- --port 5173 &
FRONTEND_PID=$!

wait
