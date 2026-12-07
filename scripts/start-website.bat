@echo off
rem RideH4: starts the website on http://localhost:3000 . Keep this window open while you use the site.
cd /d "%~dp0.."
rem Open the browser automatically once the site has had time to start.
start "" cmd /c "timeout /t 10 >nul & start http://localhost:3000"
call npm run dev
pause
