@echo off
setlocal EnableDelayedExpansion

title MemoryWeaver Service Stopper
echo ============================================================
echo               MemoryWeaver Service Stopper
echo ============================================================
echo.

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

if exist "%ROOT_DIR%\stop-memoryweaver.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%\stop-memoryweaver.ps1"
) else (
    echo [ERROR] stop-memoryweaver.ps1 not found in %ROOT_DIR%
)

:: Attempt graceful termination of known MemoryWeaver CMD windows
for %%T in (
    "MemoryWeaver - Frontend"
    "MemoryWeaver - Backend"
    "MemoryWeaver - Flask AI Service"
    "MemoryWeaver - Metadata Worker"
    "MemoryWeaver - Video Metadata Worker"
    "MemoryWeaver - Video Journal Worker"
    "MemoryWeaver - Redis"
    "MemoryWeaver - Ollama"
) do (
    taskkill /FI "WINDOWTITLE eq %%~T*" /IM cmd.exe /T /F >nul 2>&1
)

echo Done.
exit /b 0
