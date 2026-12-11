# Deploy ke Vercel + MongoDB Atlas

1. Pastikan repository sudah terhubung ke project Vercel dan root directory-nya adalah root repository ini.
2. Di **Vercel Project → Settings → Environment Variables**, tambahkan:
   - `MONGODB_URI`: connection string MongoDB Atlas (jangan gunakan prefix `VITE_`).
   - `AUTH_SECRET`: secret acak minimal 32 karakter. Buat dengan `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
   - `INITIAL_ACCOUNT_PASSWORD`: hanya diperlukan jika collection `users` masih kosong saat deploy pertama. Gunakan password acak yang kuat untuk akun admin seed. Password akun seed lainnya dibuat acak dan perlu diatur oleh admin.
3. Pastikan aturan **Network Access** di MongoDB Atlas mengizinkan koneksi dari deployment Vercel. Batasi sumber jaringan sesuai dukungan paket Vercel/Atlas; jangan menaruh URI MongoDB di kode frontend.
4. Deploy ulang. `vercel.json` menjalankan `npm run build` untuk membangun frontend dan bundle backend. Function `api/index.ts` memuat bundle backend dari `server-build/`, lalu rewrite mengarahkan semua endpoint `/api/*` ke function tersebut.
5. Buka `https://<domain-vercel>/api/health`. Deployment siap jika status HTTP 200 dan `database.isMongoConnected` bernilai `true`. Jika status 503, periksa environment variable Vercel dan log function.
6. Masuk dengan akun yang sudah tersimpan. Password lama dalam bentuk teks akan diubah menjadi hash setelah login berhasil. Untuk database baru, login sebagai admin menggunakan password `INITIAL_ACCOUNT_PASSWORD`, lalu atur password pengguna seed lainnya dari panel admin.

Endpoint data memerlukan sesi login. Perubahan data akun hanya dapat dilakukan admin, sementara pengguna lain hanya dapat memperbarui profil sendiri.
