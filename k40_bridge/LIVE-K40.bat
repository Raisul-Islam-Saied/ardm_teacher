@echo off
setlocal
cd /d "%~dp0"

if not exist ".env" (
  echo Missing .env. Copy .env.example to .env and configure it first.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required.
  pause
  exit /b 1
)

set "NEED_INSTALL="
if not exist "node_modules\node-zklib" set "NEED_INSTALL=1"
if not exist "node_modules\patch-package" set "NEED_INSTALL=1"
if defined NEED_INSTALL (
  echo Installing bridge dependencies...
  call npm install
  if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)

echo Starting live K40 sync. Keep this window open; press Ctrl+C to stop.
node src\bridge.js
set "BRIDGE_EXIT=%ERRORLEVEL%"

if not "%BRIDGE_EXIT%"=="0" (
  echo.
  echo Live K40 bridge stopped with exit code %BRIDGE_EXIT%.
)

echo.
pause
exit /b %BRIDGE_EXIT%
