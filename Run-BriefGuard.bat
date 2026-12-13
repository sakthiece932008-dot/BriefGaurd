@echo off
setlocal
cd /d "%~dp0"
if not exist ".buildenv\Scripts\python.exe" (
  echo Existing build environment not found. Run Build-Portable.bat once to set it up.
  pause
  exit /b 1
)
if not exist "dist\BriefGuard\runtime\llama-server.exe" if not exist "release-dist\BriefGuard\runtime\llama-server.exe" (
  echo Existing native runtime not found. Run Build-Portable.bat once.
  pause
  exit /b 1
)
".buildenv\Scripts\python.exe" launcher.py
if errorlevel 1 pause
