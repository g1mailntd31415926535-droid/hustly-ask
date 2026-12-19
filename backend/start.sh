#!/bin/sh
set -eu
cd "$(dirname "$0")"
[ -d .venv ] || python3 -m venv .venv
if [ ! -f .venv/.ready ]; then
  .venv/bin/python -m pip install -r requirements.txt
  touch .venv/.ready
fi
[ -f .env ] || cp .env.example .env
exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
