#!/usr/bin/env sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

echo "======================================================="
echo "  Hustly Ask — Fullstack Local Launcher (macOS/Linux)"
echo "======================================================="

if [ ! -f "$BACKEND/.env" ]; then
  cp "$BACKEND/.env.example" "$BACKEND/.env"
  echo "Created backend/.env from .env.example"
fi

if [ ! -x "$BACKEND/.venv/bin/python" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv "$BACKEND/.venv"
  "$BACKEND/.venv/bin/python" -m pip install --upgrade pip -q
  "$BACKEND/.venv/bin/python" -m pip install -r "$BACKEND/requirements.txt"
fi

if [ ! -f "$FRONTEND/.env.local" ]; then
  cp "$FRONTEND/.env.example" "$FRONTEND/.env.local"
  echo "Created frontend/.env.local from .env.example"
fi

if [ ! -d "$FRONTEND/node_modules" ]; then
  echo "Installing frontend dependencies..."
  (cd "$FRONTEND" && npm install)
fi

cleanup() {
  echo ""
  echo "Shutting down Hustly Ask servers..."
  kill "$BACK_PID" "$FRONT_PID" 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "Starting FastAPI backend at http://127.0.0.1:8000 ..."
(cd "$BACKEND" && ./.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000) &
BACK_PID=$!

sleep 2

echo "Starting Next.js frontend at http://localhost:3000 ..."
(cd "$FRONTEND" && npm run dev) &
FRONT_PID=$!

echo "======================================================="
echo "  Frontend : http://localhost:3000"
echo "  Backend  : http://127.0.0.1:8000/api/v1/health"
echo "  API Docs : http://127.0.0.1:8000/docs"
echo "  Press Ctrl+C to stop both services."
echo "======================================================="

wait
