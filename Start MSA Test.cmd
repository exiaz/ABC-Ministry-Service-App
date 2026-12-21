@echo off
setlocal
cd /d "%~dp0"
title ABC MSA - Mode Uji (Build Test)
echo Menyalakan Mode Uji MSA (Superadmin, Supervisor, Staf, Mentor) tanpa ketik sandi.
echo Terpisah dari Start MSA.cmd; semua data fiktif hilang saat ditutup.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22+ belum ditemukan. Minta operator menyiapkan runtime proyek.
  pause
  exit /b 1
)
node "%~dp0local-test-build.mjs"
set "TEST_BUILD_EXIT=%ERRORLEVEL%"
if not "%TEST_BUILD_EXIT%"=="0" pause
exit /b %TEST_BUILD_EXIT%
