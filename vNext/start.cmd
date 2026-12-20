@echo off
setlocal
cd /d "%~dp0"
if exist "%NVM_HOME%\v22.22.2\node.exe" set "PATH=%NVM_HOME%\v22.22.2;%PATH%"
if not exist node_modules\.bin\vite.cmd (
  call npm ci
  if errorlevel 1 goto fail
)
call npm run dev -- --open
if errorlevel 1 goto fail
exit /b 0
:fail
pause
exit /b 1
