@echo off
title FestCore - servidor local
cd /d "%~dp0"
echo.
echo  FestCore - rodando localmente
echo  ------------------------------
echo  Conferindo dependencias (pode levar alguns segundos)...
call npm install --no-audit --no-fund
echo.
echo  Abra no navegador: http://localhost:5173
echo  Para parar o servidor, feche esta janela.
echo.
call npm run dev -- --port 5173 --strictPort
pause
