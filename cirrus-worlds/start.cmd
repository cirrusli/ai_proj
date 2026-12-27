@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules\esbuild (
  call npm ci
  if errorlevel 1 goto fail
)
call npm run build
if errorlevel 1 goto fail
python serve.py
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check Node.js 22+, Python 3.10+ and the error above.
pause
exit /b 1
