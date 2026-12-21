@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop.ps1"
set "RESULT=%ERRORLEVEL%"
echo.
pause
exit /b %RESULT%
