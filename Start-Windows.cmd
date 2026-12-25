@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto :missing
where npm >nul 2>nul || goto :missing
if not exist node_modules\@smartspectra\node-sdk\package.json (
  echo Installing the pinned SmartSpectra runtime. This may take a few minutes.
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto :failed
)
node doctor.cjs
if errorlevel 1 goto :failed
node server.cjs --open
exit /b
:missing
echo Please install Node.js 24 from nodejs.org and reopen this launcher.
pause
exit /b 1
:failed
echo See README.md. Retry with npm ci and npm run doctor in this folder.
pause
exit /b 1
