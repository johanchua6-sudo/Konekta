# KONEKTA. — Cara Menjalankan (Hanya 3 Langkah)

1. **Ekstrak folder `konekta` ini** ke lokasi baru yang bersih (misalnya `Desktop` atau `Documents`, jangan dicampur dengan folder lama).
2. **Pindahkan file `.env.local` Anda** langsung ke dalam folder `konekta/` (sejajar dengan `package.json` dan `start_windows.bat`).
   - Pastikan isi `supabase/schema.sql` sudah dijalankan sekali di **Supabase Dashboard → SQL Editor → Run**.
   - Di **Supabase Dashboard → Authentication → Providers → Email**, matikan **Confirm email** lalu klik **Save** agar pendaftaran akun pertama langsung masuk ke dashboard.
3. **Jalankan aplikasi:**
   - Di Windows: klik dua kali **`start_windows.bat`** (otomatis `npm install` & menyalakan `http://localhost:3000`).
   - Atau lewat Terminal VS Code di dalam folder `konekta`:
     ```bash
     npm install
     npm run dev
     ```
