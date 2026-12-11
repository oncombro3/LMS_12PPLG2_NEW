# Struktur Backend

## Alur request

1. `server.ts` menyiapkan Express, menghubungkan database, lalu mendaftarkan route.
2. Rewrite di `vercel.json` mengirim request `/api/*` ke function `api/index.ts`. Function memuat bundle backend yang dibuat ke `server-build/`, lalu meneruskan path tersebut ke Express.
3. Route publik menangani health check dan login.
4. `middleware/auth.ts` memeriksa sesi dan izin sebelum route data dijalankan.
5. Route domain membaca atau mengubah data melalui model di `models.ts` dan koneksi di `db.ts`.

## Pembagian file

- `db.ts`: koneksi MongoDB, status database, seed, dan penyimpanan lokal untuk development tanpa URI.
- `models.ts`: skema dan model Mongoose.
- `auth.ts`: hash password serta pembuatan dan verifikasi token sesi.
- `middleware/auth.ts`: autentikasi dan otorisasi request.
- `routes/public.ts`: health check dan login.
- `routes/school.ts`: kelas, akun, mata pelajaran, dan jurusan.
- `routes/exams.ts`: endpoint ujian.
- `routes/learning.ts`: asesmen, tugas, materi, dan kuis.
- `routes/communication.ts`: pengumuman, presensi, dan statistik eksekutif.
- `utils/userSerialization.ts`: menyaring field akun sebelum dikirim melalui API.

Saat menambah endpoint, pilih file route sesuai domain dan daftarkan route tersebut dari `server.ts`. Endpoint data harus berada setelah middleware autentikasi agar aturan akses tetap berlaku.
