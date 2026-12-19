@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  where py >nul 2>&1
  if errorlevel 1 (python -m venv .venv) else (py -3 -m venv .venv)
)
if not exist ".venv\Scripts\python.exe" goto error
if not exist ".venv\.ready" (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto error
  echo ready>".venv\.ready"
)
if not exist .env copy .env.example .env
echo Open http://127.0.0.1:8000/docs once the server starts.
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto error
exit /b 0
:error
echo Check Python 3.11 or 3.12, internet for installation, and port 8000.
pause
exit /b 1
