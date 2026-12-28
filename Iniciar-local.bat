@echo off
setlocal
cd /d "%~dp0"
title Agile Workspace v0.2 - Local
where node >nul 2>nul
if errorlevel 1 (
 echo Instala Node.js 22.13 o posterior, preferiblemente una version LTS actual.
 pause
 exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a===22&&13>b||22>a)process.exit(1)"
if errorlevel 1 (
 echo Necesitas Node.js 22.13 o posterior.
 pause
 exit /b 1
)
if not exist node_modules\ (call npm ci
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
set "HOST=127.0.0.1"
set "PORT=3030"
echo Abre http://127.0.0.1:3030 cuando el servidor muestre la clave.
call npm start
pause
