@echo off
setlocal
cd /d "%~dp0"
node scripts\pack-all.mjs %*
if errorlevel 1 (
  echo.
  echo [pack] FAILED
) else (
  echo.
  echo [pack] OK
)
if "%~1"=="" pause
