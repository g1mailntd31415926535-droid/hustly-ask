@echo off
setlocal enabledelayedexpansion

echo =======================================================
echo   Hustly Ask — Fullstack Local Launcher (Windows)
echo =======================================================

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"

echo.
echo [1/4] Checking backend environment...
if not exist "%BACKEND%\.env" (
  copy "%BACKEND%\.env.example" "%BACKEND%\.env" >nul
  echo   Created backend\.env from .env.example
)

if not exist "%BACKEND%\.venv\Scripts\python.exe" (
  echo   Creating Python virtual environment in backend\.venv...
  where py >nul 2>&1
  if %errorlevel%==0 (
    py -3.12 -m venv "%BACKEND%\.venv" 2>nul || python -m venv "%BACKEND%\.venv"
  ) else (
    python -m venv "%BACKEND%\.venv"
  )
  echo   Installing backend Python dependencies...
  "%BACKEND%\.venv\Scripts\python.exe" -m pip install --upgrade pip -q
  "%BACKEND%\.venv\Scripts\python.exe" -m pip install -r "%BACKEND%\requirements.txt"
)

echo.
echo [2/4] Checking frontend environment...
if not exist "%FRONTEND%\.env.local" (
  copy "%FRONTEND%\.env.example" "%FRONTEND%\.env.local" >nul
  echo   Created frontend\.env.local from .env.example
)

if not exist "%FRONTEND%\node_modules" (
  echo   Installing frontend npm packages...
  pushd "%FRONTEND%"
  call npm install
  popd
)

echo.
echo [3/4] Starting FastAPI Backend on http://localhost:8000 ...
start "Hustly Ask Backend (8000)" cmd /k "cd /d "%BACKEND%" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

timeout /t 3 /nobreak >nul

echo.
echo [4/4] Starting Next.js Frontend on http://localhost:3000 ...
start "Hustly Ask Frontend (3000)" cmd /k "cd /d "%FRONTEND%" && npm run dev"

echo.
echo =======================================================
echo   Hustly Ask is starting!
echo   Frontend : http://localhost:3000
echo   Backend  : http://localhost:8000/api/v1/health
echo   API Docs : http://localhost:8000/docs
echo =======================================================
endlocal
