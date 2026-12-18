@echo off
cd /d "%~dp0"
if exist "%NVM_HOME%\v22.22.2\node.exe" (
  "%NVM_HOME%\v22.22.2\node.exe" server/main.mjs
) else (
  node server/main.mjs
)
if errorlevel 1 pause
