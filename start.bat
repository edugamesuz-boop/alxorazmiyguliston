@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js o‘rnatilmagan. https://nodejs.org dan yuklab oling & pause & exit /b)
start "" http://localhost:8888
node dev-server.mjs
