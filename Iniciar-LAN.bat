@echo off
setlocal
cd /d "%~dp0"
title Agile Workspace v0.2 - LAN
where node >nul 2>nul
if errorlevel 1 (
 echo Instala Node.js 22.13 o posterior.
 pause
 exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a===22&&13>b||22>a)process.exit(1)"
if errorlevel 1 (
 echo Necesitas Node.js 22.13 o posterior.
 pause
 exit /b 1
)
echo ATENCION: HTTP sin cifrado, solo red privada autorizada y datos de prueba.
choice /C SN /M "Deseas continuar"
if errorlevel 2 exit /b 0
if not exist node_modules\ (call npm ci
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
set "HOST=0.0.0.0"
set "PORT=3030"
echo Consulta tu IPv4 con ipconfig. No expongas este puerto a internet.
call npm start
pause
