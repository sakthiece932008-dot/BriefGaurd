@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
set "PY=.buildenv\Scripts\python.exe"
if not exist "%PY%" set "PY=..\.buildenv\Scripts\python.exe"
if not exist "%PY%" exit /b 1
"%PY%" launcher.py --verify-suite
