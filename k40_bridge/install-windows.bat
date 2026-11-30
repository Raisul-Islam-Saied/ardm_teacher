@echo off
setlocal
cd /d "%~dp0"
if not exist .env (
  copy .env.example .env >nul
  echo Please edit .env, then run install-windows.bat again.
  exit /b 1
)
where node >nul 2>nul || (
  echo Node.js 18 or newer is required.
  exit /b 1
)
call npm install
call npm install -g pm2 pm2-windows-startup
call pm2-startup install
call pm2 start src\bridge.js --name ardm-k40-bridge
call pm2 save
echo K40 bridge installed and started.
