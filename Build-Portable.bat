@echo off
setlocal
cd /d "%~dp0"
if not exist ".buildenv\Scripts\python.exe" (
  python -m venv .buildenv || goto fail
)
".buildenv\Scripts\python.exe" -c "import fastapi,pydantic,uvicorn,httpx,PyInstaller" 2>nul
if errorlevel 1 (
  ".buildenv\Scripts\python.exe" -m pip install -r requirements.txt -r requirements-dev.txt pyinstaller || goto fail
)
".buildenv\Scripts\python.exe" build_portable.py || goto fail
pause
exit /b 0
:fail
echo Build failed. Review the error above. No new verified portable ZIP was created.
pause
exit /b 1
