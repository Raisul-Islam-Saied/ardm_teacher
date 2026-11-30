@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "BACKUP_REPO=Raisul-Islam-Saied/attendence_bridge"
set "BACKUP_DIR=%USERPROFILE%\K40-Bridge-GitHub-Backup"

where gh >nul 2>nul
if errorlevel 1 (
  echo GitHub CLI ^(gh^) is not installed. Install it from https://cli.github.com/ and run gh auth login.
  exit /b 1
)

gh auth status >nul 2>nul
if errorlevel 1 (
  echo GitHub CLI is not logged in. Run: gh auth login
  exit /b 1
)

gh auth setup-git
if errorlevel 1 (
  echo Could not configure GitHub CLI credentials for git.
  exit /b 1
)

for /f "delims=" %%P in ('gh repo view "%BACKUP_REPO%" --json isPrivate --jq ".isPrivate" 2^>nul') do set "REPO_PRIVATE=%%P"
if /i not "%REPO_PRIVATE%"=="true" (
  echo Backup stopped: %BACKUP_REPO% is not confirmed as a private repository.
  echo Check the repository name, your GitHub access, and repository visibility.
  exit /b 1
)

for /f "delims=" %%B in ('gh repo view "%BACKUP_REPO%" --json defaultBranchRef --jq ".defaultBranchRef.name" 2^>nul') do set "BACKUP_BRANCH=%%B"
if "%BACKUP_BRANCH%"=="" (
  echo Could not determine the repository default branch.
  exit /b 1
)

if not exist "data\synced-state.json" (
  echo No sync state found yet. Run SYNC-K40.bat successfully first.
  exit /b 1
)

if not exist "%BACKUP_DIR%\.git" (
  if exist "%BACKUP_DIR%" (
    echo Backup destination exists but is not a Git repository:
    echo %BACKUP_DIR%
    exit /b 1
  )
  gh repo clone "%BACKUP_REPO%" "%BACKUP_DIR%"
  if errorlevel 1 exit /b 1
)

for /f "delims=" %%R in ('git -C "%BACKUP_DIR%" remote get-url origin 2^>nul') do set "REMOTE_URL=%%R"
if /i not "%REMOTE_URL%"=="https://github.com/Raisul-Islam-Saied/attendence_bridge" if /i not "%REMOTE_URL%"=="https://github.com/Raisul-Islam-Saied/attendence_bridge.git" if /i not "%REMOTE_URL%"=="git@github.com:Raisul-Islam-Saied/attendence_bridge.git" (
  echo Backup stopped: the local backup folder points to a different repository.
  exit /b 1
)

git -C "%BACKUP_DIR%" rev-parse --verify "origin/%BACKUP_BRANCH%" >nul 2>nul
if not errorlevel 1 (
  git -C "%BACKUP_DIR%" pull --rebase origin "%BACKUP_BRANCH%"
  if errorlevel 1 (
    echo Could not pull the latest GitHub backup. Resolve the repository issue and retry.
    exit /b 1
  )
)

if not exist "%BACKUP_DIR%\data" mkdir "%BACKUP_DIR%\data"
copy /y "data\synced-state.json" "%BACKUP_DIR%\data\synced-state.json" >nul
if errorlevel 1 exit /b 1

git -C "%BACKUP_DIR%" add -f -- data/synced-state.json
if errorlevel 1 exit /b 1

for /f "delims=" %%F in ('git -C "%BACKUP_DIR%" diff --cached --name-only') do (
  if /i not "%%F"=="data/synced-state.json" (
    echo Backup stopped: unrelated staged file found: %%F
    echo Unstage or review it manually before retrying.
    exit /b 1
  )
)

git -C "%BACKUP_DIR%" diff --cached --quiet
if not errorlevel 1 (
  echo GitHub backup already up to date.
  exit /b 0
)

for /f "delims=" %%U in ('gh api user --jq ".login" 2^>nul') do set "GH_USER=%%U"
if not "%GH_USER%"=="" (
  git -C "%BACKUP_DIR%" config user.name "%GH_USER%"
  git -C "%BACKUP_DIR%" config user.email "%GH_USER%@users.noreply.github.com"
)

for /f "delims=" %%D in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HH-mm-ss"') do set "BACKUP_TIME=%%D"
git -C "%BACKUP_DIR%" commit -m "K40 sync state backup %BACKUP_TIME%"
if errorlevel 1 exit /b 1

git -C "%BACKUP_DIR%" push -u origin "HEAD:%BACKUP_BRANCH%"
if errorlevel 1 (
  echo GitHub push failed. Local backup is committed at:
  echo %BACKUP_DIR%
  exit /b 1
)

echo K40 sync state backed up to private GitHub repository.
exit /b 0
