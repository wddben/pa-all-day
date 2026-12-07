@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo 正在首次构建 PA All Day 生产产物...
  call npm run build
)
start "" "http://localhost:4174/"
python scripts\start_pa_cinema_server.py 4174
pause
