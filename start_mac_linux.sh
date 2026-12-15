#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if [ ! -f ".env.local" ]; then
  echo "[PERHATIAN] Taruh file .env.local Anda di folder konekta ini terlebih dahulu!"
  exit 1
fi
if [ ! -d "node_modules" ]; then
  echo "[1/2] Menginstal paket npm..."
  npm install
fi
echo "[2/2] Menjalankan Konekta di http://localhost:3000 ..."
npm run dev
