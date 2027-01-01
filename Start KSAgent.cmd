@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.13 or later to run KSAgent.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  if not exist "node_modules\vite\package.json" (
    call npm ci
    if errorlevel 1 goto failed
  )
  call npm run build
  if errorlevel 1 goto failed
)
node --env-file-if-exists=.env launch.mjs
if errorlevel 1 goto failed
exit /b 0
:failed
echo KSAgent could not start. See the message above.
pause
exit /b 1
