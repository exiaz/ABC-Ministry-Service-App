@echo off
setlocal
cd /d "%~dp0"
title ABC MSA - Demo Inventaris
echo Demo inventaris dan kustodian dengan data fiktif.
echo Terpisah dari Start MSA.cmd; data demo hilang saat ditutup.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22+ belum ditemukan. Minta operator menyiapkan runtime proyek.
  pause
  exit /b 1
)
node "%~dp0local-inventory-demo.mjs"
set "DEMO_EXIT=%ERRORLEVEL%"
if not "%DEMO_EXIT%"=="0" pause
exit /b %DEMO_EXIT%
