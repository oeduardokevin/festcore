@echo off
title FestCore - servidor local
cd /d "%~dp0"
echo.
echo  FestCore - rodando localmente
echo  ------------------------------
if not exist node_modules (
  echo  Instalando dependencias pela primeira vez, aguarde...
  call npm install
)
echo.
echo  Abra no navegador: http://localhost:5173
echo  Para parar o servidor, feche esta janela.
echo.
call npm run dev -- --port 5173 --strictPort
pause
