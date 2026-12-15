@echo off
cd /d "%~dp0"
echo ============================================================
echo   KONEKTA. MULTI-TENANT SAAS (NEXT.JS + SUPABASE)
echo ============================================================
if not exist ".env.local" (
  echo [PERHATIAN] File .env.local belum ditemukan di folder ini!
  echo Silakan taruh file .env.local Anda sejajar dengan package.json,
  echo lalu jalankan ulang start_windows.bat ini.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo [1/2] Menginstal paket npm pertama kali (mohon tunggu 1-2 menit)...
  call npm install
)
echo [2/2] Menjalankan server Konekta di http://localhost:3000 ...
call npm run dev
pause
