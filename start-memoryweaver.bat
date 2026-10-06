@echo off
setlocal EnableDelayedExpansion

title MemoryWeaver Launcher
echo ============================================================
echo               MemoryWeaver Development Launcher
echo       The Privacy-First Personal Memory Operating System
echo ============================================================
echo.

REM 1. Path Setup - Robust relative path handling
cd /d "%~dp0"
set "ROOT_DIR=%CD%"

REM 2. Preflight Directory Checks
if not exist "%ROOT_DIR%\server" (
    echo [ERROR] server directory not found at: "%ROOT_DIR%\server"
    goto :error_exit
)

if not exist "%ROOT_DIR%\AI" (
    echo [ERROR] AI directory not found at: "%ROOT_DIR%\AI"
    goto :error_exit
)

REM 3. Python and Virtual Environment Checks
set "PYTHON_EXE=%ROOT_DIR%\AI\.venv\Scripts\python.exe"
set "CELERY_EXE=%ROOT_DIR%\AI\.venv\Scripts\celery.exe"

if not exist "%PYTHON_EXE%" (
    echo [ERROR] Python virtual environment executable not found:
    echo         "%PYTHON_EXE%"
    echo.
    echo Please set up the AI Python virtual environment first:
    echo   python -m venv AI\.venv
    echo   AI\.venv\Scripts\pip install -r AI\requirements.txt
    goto :error_exit
)

if not exist "%CELERY_EXE%" (
    echo [ERROR] Celery executable not found in virtual environment:
    echo         "%CELERY_EXE%"
    echo Please install dependencies:
    echo   AI\.venv\Scripts\pip install -r AI\requirements.txt
    goto :error_exit
)

REM 4. Node.js and npm Checks
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not found on system PATH. Please install Node.js version 20+ or 22+.
    goto :error_exit
)

where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] npm is not found on system PATH.
    goto :error_exit
)

if not exist "%ROOT_DIR%\node_modules" (
    echo [WARN] Root node_modules not found. Running npm install may be required.
)

if not exist "%ROOT_DIR%\server\node_modules" (
    echo [WARN] Server node_modules not found. Running npm --prefix server install may be required.
)

REM 5. Environment Files Audit
if not exist "%ROOT_DIR%\.env" (
    echo [WARN] Root .env file missing. Using frontend defaults.
)
if not exist "%ROOT_DIR%\server\.env" (
    echo [WARN] server\.env file missing. Please check server\.env.example.
)
if not exist "%ROOT_DIR%\AI\.env" (
    echo [WARN] AI\.env file missing. Please configure AI\.env.
)

echo [OK] Preflight checks passed.
echo.

REM 6. Message Broker Check and Launch - Redis or RabbitMQ
echo Checking Message Broker...
netstat -ano | findstr :6379 | findstr LISTENING >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo [OK] Redis message broker is already active on port 6379.
) else (
    netstat -ano | findstr :5672 | findstr LISTENING >nul 2>&1
    if %ERRORLEVEL% equ 0 (
        echo [OK] RabbitMQ message broker is already active on port 5672.
    ) else (
        set "REDIS_BIN="
        if exist "C:\Program Files\Redis\redis-server.exe" (
            set "REDIS_BIN=C:\Program Files\Redis\redis-server.exe"
        ) else (
            where redis-server >nul 2>&1 && set "REDIS_BIN=redis-server"
        )

        if defined REDIS_BIN (
            echo [STARTING] Redis Message Broker on port 6379...
            start "MemoryWeaver - Redis" cmd /k "!REDIS_BIN!"
            ping -n 3 127.0.0.1 >nul
        ) else (
            echo [WARN] No active message broker detected on port 6379 for Redis or 5672 for RabbitMQ.
            echo        Celery workers will attempt to connect based on CELERY_BROKER_URL in AI\.env.
        )
    )
)

REM 7. Ollama Local LLM Check and Launch
echo Checking Ollama LLM Provider...
netstat -ano | findstr :11434 | findstr LISTENING >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo [OK] Ollama server is already active on port 11434.
) else (
    where ollama >nul 2>&1
    if %ERRORLEVEL% equ 0 (
        echo [STARTING] Ollama Local LLM Server on port 11434...
        start "MemoryWeaver - Ollama" cmd /k ollama serve
        ping -n 3 127.0.0.1 >nul
    ) else (
        echo [INFO] Ollama command not found on PATH.
        echo        If using LLM_PROVIDER=local, install Ollama from https://ollama.com
    )
)

REM 8. Start Flask AI Trigger and Retrieval Microservice
echo.
echo [STARTING] Flask AI Service on port 6001...
start "MemoryWeaver - Flask AI Service" /D "%ROOT_DIR%\AI" cmd /k .venv\Scripts\python.exe trigger_service.py
ping -n 3 127.0.0.1 >nul

REM 9. Start Isolated Celery Workers
echo.
echo [STARTING] Worker 1: Metadata Worker - Queues: metadata_extraction_queue, celery...
start "MemoryWeaver - Metadata Worker" /D "%ROOT_DIR%\AI" cmd /k .venv\Scripts\celery.exe -A celery_app worker -Q metadata_extraction_queue,celery -n metadata_worker@localhost -l INFO -P solo

echo [STARTING] Worker 2: Video Metadata Worker - Queue: video_metadata_queue...
start "MemoryWeaver - Video Metadata Worker" /D "%ROOT_DIR%\AI" cmd /k .venv\Scripts\celery.exe -A celery_app worker -Q video_metadata_queue -n video_metadata_worker@localhost -l INFO -P solo

echo [STARTING] Worker 3: Video Journal Worker - Queues: video_journal_generation, video_journal_queue...
start "MemoryWeaver - Video Journal Worker" /D "%ROOT_DIR%\AI" cmd /k .venv\Scripts\celery.exe -A celery_app worker -Q video_journal_generation,video_journal_queue -n video_journal_worker@localhost -l INFO -P solo
ping -n 3 127.0.0.1 >nul

REM 10. Start Node.js Express Backend
echo.
echo [STARTING] Express Backend Server on port 5000...
start "MemoryWeaver - Backend" /D "%ROOT_DIR%\server" cmd /k npm run dev
ping -n 3 127.0.0.1 >nul

REM 11. Start React Vite Frontend
echo.
echo [STARTING] React and Vite Frontend on port 5173...
start "MemoryWeaver - Frontend" /D "%ROOT_DIR%" cmd /k npm run dev

echo.
echo ============================================================
echo           All MemoryWeaver Services Dispatched!
echo ============================================================
echo   Frontend:              http://localhost:5173
echo   Backend API:           http://localhost:5000/api
echo   Flask AI Microservice: http://127.0.0.1:6001
echo   Metadata Worker:       queue: metadata_extraction_queue, celery
echo   Video Metadata Worker: queue: video_metadata_queue
echo   Video Journal Worker:  queue: video_journal_generation, video_journal_queue
echo ============================================================
echo   To stop all development services, run:
echo     stop-memoryweaver.bat
echo ============================================================
echo.
exit /b 0

:error_exit
echo.
echo [FAILED] MemoryWeaver launcher aborted due to configuration errors.
echo Press any key to exit...
pause >nul
exit /b 1
