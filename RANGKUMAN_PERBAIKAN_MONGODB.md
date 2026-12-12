# Rangkuman Kesalahan dan Perbaikan Koneksi MongoDB

**Proyek:** LMS 12 PPLG 2  
**Tanggal pemeriksaan:** 12 Desember 2026  
**Status akhir:** Pengguna mengonfirmasi fitur sudah bisa digunakan. Runtime Logs Vercel menunjukkan koneksi ke MongoDB Atlas berhasil.

## Ringkasan

Masalah utamanya bukan karena proyek hanya memiliki frontend. Proyek memiliki backend, tetapi konfigurasi deployment API dan connection string MongoDB sempat membuat backend tidak dapat melayani permintaan dengan benar. Akibatnya, pendaftaran akun gagal tersimpan ke database online.

## Kesalahan, dampak, dan perbaikan

| Masalah | Dampak | Perbaikan |
|---|---|---|
| Konfigurasi deployment API Vercel sempat tidak mengarahkan request API dengan benar dan bundle backend tidak ditemukan di runtime. | Endpoint API pernah memberikan 404 atau 500. | Konfigurasi rewrite API dan lokasi bundle backend Vercel diperbaiki. |
| Kredensial database MongoDB pada `MONGODB_URI` tidak cocok dengan database user Atlas. | Runtime Logs mencatat `bad auth: authentication failed`; API mengembalikan 503. | Pastikan username dan password yang dipakai adalah kredensial **database user** Atlas, perbarui `MONGODB_URI` di Vercel, lalu redeploy Production. |
| Host SRV pada `MONGODB_URI` sempat memakai nama pendek, bukan hostname cluster lengkap. | Runtime Logs mencatat `querySrv ENOTFOUND _mongodb._tcp...`; host tidak dapat ditemukan. | Salin hostname lengkap melalui Atlas **Connect → Drivers**. Jangan menggantinya dengan nama project atau nama cluster pendek. |
| Nama database tujuan tidak dicantumkan secara eksplisit pada URI. | Koneksi berisiko menggunakan database default, sehingga data dicari di database yang berbeda. | Cantumkan nama database tujuan, misalnya `/lms_sekolah`, sebelum parameter query URI. |
| Pesan frontend menyebut MongoDB dan `AUTH_SECRET` sekaligus. | Kedua jenis konfigurasi mudah tertukar saat mencari penyebab. | `AUTH_SECRET` harus tersedia untuk autentikasi aplikasi, tetapi error `bad auth` dan `ENOTFOUND` berasal dari konfigurasi MongoDB, bukan `AUTH_SECRET`. |
| Log build berisi peringatan npm dan ukuran bundle frontend. | Peringatan tersebut tampak seperti penyebab kegagalan database. | Peringatan build itu bukan bukti kegagalan koneksi MongoDB. Runtime Logs adalah tempat untuk memeriksa koneksi backend. |

## Format URI

Gunakan connection string dari Atlas, dengan hostname cluster lengkap dan nama database yang dituju. Contoh berikut hanya pola—bukan nilai siap pakai:

```text
mongodb+srv://USER:PASSWORD@HOST_LENGKAP.mongodb.net/lms_sekolah?retryWrites=true&w=majority
```

Ganti bagian contoh dengan nilai dari Atlas. Jangan mengirim atau memasukkan URI, password, maupun secret ke dokumen publik. Jika password mengandung karakter khusus, encode karakter tersebut sesuai aturan URL.

## Bukti verifikasi akhir

Pada Runtime Logs Vercel sekitar **07:05 WIB, 12 Desember 2026**, terlihat:

- `Connected successfully to online school database.`
- `Seeding check completed.`

Ini membuktikan backend berhasil terhubung ke MongoDB Atlas pada saat pemeriksaan. Pengguna kemudian mengonfirmasi bahwa fitur sudah berfungsi.

## Cara memeriksa pendaftaran berikutnya

1. Pastikan deployment Production terbaru berstatus **Ready**.
2. Buat satu akun uji baru melalui aplikasi.
3. Periksa Runtime Logs untuk request `POST /api/users`; pastikan tidak ada 503 atau error koneksi.
4. Di Atlas Data Explorer, buka database `lms_sekolah`, collection `users`, lalu cari akun uji tersebut.

## Catatan keamanan

- Jangan membagikan screenshot yang menampilkan `MONGODB_URI`, password, `AUTH_SECRET`, atau password akun uji.
- Kredensial akun uji yang pernah terlihat pada screenshot sebaiknya diganti, terutama jika pernah digunakan ulang.
- File `local-database.json` adalah data lokal proyek; file tersebut bukan bukti bahwa data sudah tersimpan di MongoDB Atlas dan tidak perlu dihapus untuk memperbaiki koneksi.

