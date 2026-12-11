@echo off
cd /d "%~dp0"
call npm install
if errorlevel 1 pause & exit /b 1
call npm run build
if errorlevel 1 pause & exit /b 1
echo Production build created in the dist folder.
pause
