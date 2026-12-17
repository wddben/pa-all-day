@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo 正在首次构建 PA All Day 生产产物...
  call npm run build
)
python scripts\start_pa_cinema_server.py 4188 --open
pause
