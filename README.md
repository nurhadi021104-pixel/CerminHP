# Cermin Kamera Live

Aplikasi contoh siaran kamera **berdasarkan persetujuan aktif**. Pengguna tidak menyalakan kamera saat masuk. Admin hanya dapat meminta akses; pengguna harus menyetujui permintaan di perangkatnya, lalu browser meminta izin kamera.

## Fitur dan batasan
- Tidak ada akses kamera tersembunyi atau aktivasi kamera jarak jauh.
- Kamera dimulai hanya setelah pengguna menyetujui permintaan admin dan Chrome memberikan izin.
- Pengguna dapat menghentikan siaran kapan saja.
- Tidak meminta mikrofon, tidak merekam, dan tidak menyimpan video.
- Hanya satu dashboard admin aktif pada satu waktu.
- Admin harus memasukkan kata sandi yang disimpan di server, bukan di kode browser.

## Menjalankan secara lokal
Membutuhkan Node.js 20+.

```bash
npm install
```

Salin `.env.example` menjadi `.env`, lalu ubah `ADMIN_PASSWORD` menjadi rahasia acak minimal 16 karakter. Jangan unggah `.env` ke GitHub.

Jalankan:

```bash
ADMIN_PASSWORD="ganti-dengan-rahasia-panjang" npm start
```

Buka `http://localhost:3000`. Untuk kamera di HP/perangkat lain, gunakan deployment HTTPS; browser biasanya hanya mengizinkan kamera pada HTTPS atau localhost.

## Deploy
Deploy sebagai aplikasi Node.js pada layanan yang mendukung WebSocket (misalnya Render atau Railway):
- Build/install: `npm install`
- Start: `npm start`
- Environment variable: `ADMIN_PASSWORD` dengan nilai rahasia kuat.
- Gunakan HTTPS dan aktifkan perlindungan akun admin.
- Jangan menaruh kata sandi admin di HTML, JavaScript, repositori, atau URL.

## Catatan koneksi video
Contoh ini memakai STUN publik untuk membantu koneksi WebRTC. Pada sebagian jaringan seluler/Wi-Fi, koneksi langsung mungkin gagal. Untuk penggunaan produksi, tambahkan TURN server tepercaya dan batasi aksesnya. Jangan gunakan server TURN publik sembarangan.

## Peringatan privasi
Sebelum dipakai publik, tambahkan kebijakan privasi, batas retensi log, perlindungan brute-force/rate limiting, dan mekanisme penghapusan data. Jangan meminta pengguna menyiarkan kamera di tempat privat atau situasi yang membuat mereka tidak nyaman.
