@echo off
setlocal EnableExtensions EnableDelayedExpansion
title JewelFlow ERP - Bansi Jewellers (MySQL 8.4 Desktop Launcher)
cd /d "%~dp0"

echo ================================================================
echo   JEWELFLOW ERP - BANSI JEWELLERS (Jamnagar Showroom)
echo   Unified MySQL 8.4 Backend (:5000) + React Frontend (:5173)
echo ================================================================
echo.

REM 1. Check Node.js installation
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in your system PATH.
    echo Please install Node.js LTS v20 or newer from https://nodejs.org/
    pause
    exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -v') do set NODE_MAJOR=%%v
set NODE_MAJOR=%NODE_MAJOR:v=%
if %NODE_MAJOR% LSS 20 (
    echo [ERROR] Node.js v20+ is required. Found:
    node -v
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm was not found in PATH. Please reinstall Node.js LTS.
    pause
    exit /b 1
)

echo [OK] Node.js detected:
node -v

REM 2. Verify backend and frontend directories exist
if not exist "backend\package.json" (
    echo [ERROR] backend\package.json is missing. Extract the complete ZIP first.
    pause
    exit /b 1
)
if not exist "frontend\package.json" (
    echo [ERROR] frontend\package.json is missing. Extract the complete ZIP first.
    pause
    exit /b 1
)

REM 3. Prepare backend/.env ONLY if missing (never overwrite existing config)
if not exist "backend\.env" (
    if exist "backend\.env.example" (
        copy /Y "backend\.env.example" "backend\.env" >nul
        echo [INFO] Created backend\.env from backend\.env.example.
        echo [ACTION] Please review DB_USER, DB_PASSWORD, DB_NAME, and JWT_SECRET in backend\.env.
    ) else (
        echo [ERROR] backend\.env.example not found.
        pause
        exit /b 1
    )
) else (
    echo [OK] Existing backend\.env detected.
)

REM 4. Install dependencies on first run
if not exist "backend\node_modules" (
    echo.
    echo [SETUP] Installing backend dependencies...
    pushd backend
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Backend dependency installation failed.
        pause
        exit /b 1
    )
    popd
)

if not exist "frontend\node_modules" (
    echo.
    echo [SETUP] Installing frontend dependencies...
    pushd frontend
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Frontend dependency installation failed.
        pause
        exit /b 1
    )
    popd
)

REM 5. Run non-destructive MySQL 8.4 schema migrations (preserves existing data)
echo.
echo [DB] Verifying MySQL 8.4 migrations (preserving existing accounts and settings)...
pushd backend
call npm run migrate
if errorlevel 1 (
    popd
    echo [ERROR] MySQL migration failed. Verify MySQL 8.4 is running and backend\.env credentials are correct.
    pause
    exit /b 1
)
popd

echo.
echo [READY] Starting Backend API (http://localhost:5000) and Frontend (http://localhost:5173)...
echo         Close the opened terminal windows or press Ctrl+C inside them to stop.
echo.

start "JewelFlow Backend API (MySQL 8.4)" cmd /k "cd /d "%~dp0backend" && npm run dev"
timeout /t 3 /nobreak >nul
start "JewelFlow Frontend (Vite React)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 4 /nobreak >nul
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "http://localhost:5173"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "http://localhost:5173"
) else (
    start "" "http://localhost:5173"
)

endlocal
