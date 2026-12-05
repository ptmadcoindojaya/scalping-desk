@echo off
setlocal enabledelayedexpansion

set "NO_PAUSE=0"
set "COMMIT_MSG="

:parse_args
if "%~1"=="" goto after_args
if /I "%~1"=="--no-pause" (
  set "NO_PAUSE=1"
) else (
  if "!COMMIT_MSG!"=="" (
    set "COMMIT_MSG=%~1"
  ) else (
    set "COMMIT_MSG=!COMMIT_MSG! %~1"
  )
)
shift
goto parse_args

:after_args
cd /d "%~dp0"

echo ==========================================
echo   Deploy Scalping Desk BEI ke GitHub
echo ==========================================

if not exist ".git" (
  echo [ERROR] Folder ini belum diinisialisasi sebagai repository Git.
  goto finish_error
)

:: Pastikan .env tidak ikut ter-track
git ls-files --error-unmatch .env >nul 2>&1
if %errorlevel%==0 (
  echo [PERINGATAN] File .env terdeteksi di Git index! Menghapus dari tracking...
  git rm --cached .env >nul 2>&1
)

echo.
echo [1/3] Menambahkan perubahan (git add .)...
git add .
if errorlevel 1 goto finish_error

:: Cek apakah ada perubahan yang di-stage
git diff --cached --quiet
if %errorlevel%==0 (
  echo.
  echo Tidak ada perubahan baru untuk di-commit.
  echo Memastikan branch main tersinkron ke origin...
  git push origin main
  if errorlevel 1 goto finish_error
  goto finish_ok
)

if "!COMMIT_MSG!"=="" (
  for /f "tokens=1-3 delims=/.- " %%a in ("%date%") do set "D1=%%a-%%b-%%c"
  set "T1=%time:~0,5%"
  set "T1=!T1: =0!"
  set "COMMIT_MSG=Update Scalping Desk BEI (!D1! !T1!)"
)

echo.
echo [2/3] Melakukan commit: "!COMMIT_MSG!"
git commit -m "!COMMIT_MSG!"
if errorlevel 1 goto finish_error

echo.
echo [3/3] Push ke origin main...
git push origin main
if errorlevel 1 goto finish_error

:finish_ok
echo.
echo ==========================================
echo   DEPLOY SELESAI - BERHASIL PUSH KE MAIN
echo ==========================================
if "%NO_PAUSE%"=="0" pause
exit /b 0

:finish_error
echo.
echo ==========================================
echo   DEPLOY GAGAL - PERIKSA PESAN ERROR
echo ==========================================
if "%NO_PAUSE%"=="0" pause
exit /b 1
