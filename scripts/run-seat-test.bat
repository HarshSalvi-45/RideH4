@echo off
rem RideH4: runs the live simultaneous seat test (Part 13). Double-click to run.
cd /d "%~dp0.."
call npm run test:seats
echo.
pause
