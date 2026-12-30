@echo off
setlocal
cd /d "%~dp0"
title Agile Workspace - Acceso publico
if not exist node_modules\ (
  call npm ci
  if errorlevel 1 goto error
)
set "HOST=127.0.0.1"
set "PORT=3030"
set "AW_TUNNEL="
call npm run build
if errorlevel 1 goto error
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0ngrok-start.ps1"
if errorlevel 1 goto error
exit /b 0
:error
pause
exit /b 1
