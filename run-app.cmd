@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 18 or newer, then run this file again.
  pause
  exit /b 1
)
start "Pod Ledger server" /D "%~dp0" cmd /k "node server.js"
timeout /t 2 /nobreak >nul
start "" "http://localhost:3000"
