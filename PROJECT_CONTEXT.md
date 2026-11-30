# STATUS PROYEK & KONTEKS: MONEV SKI v4

## 1. Spesifikasi Teknis Berjalan
- **Database**: PostgreSQL (`monev_ski`) dengan 12 tabel inti resmi SRS dan skema Prisma v6.
- **Backend API**: NestJS di `http://localhost:3001` (CORS aktif untuk port 3000).
- **Frontend App**: Next.js App Router di `http://localhost:3000`.
- **Sesi Autentikasi**: JWT Token disimpan di localStorage dengan kunci `monev_token` dan `monev_user`.

## 2. Modul yang Sudah Selesai
1. Koneksi database PostgreSQL via Prisma Service & Global Prisma Module.
2. Modul Autentikasi (`/auth/login`): Mendukung verifikasi login NIP & Password terenkripsi bcrypt.
3. Modul Profil Akun:
   - `GET /auth/profile`: Membaca identitas akun aktif.
   - `PUT /auth/profile`: Memperbarui Nama Lengkap, NIP/Username, dan Kata Sandi dengan validasi sandi lama.
4. Antarmuka Frontend:
   - Halaman Login (`/login`)
   - Halaman Pengaturan Profil (`/profile`)
   - Dashboard Sederhana (`/`)

## 3. Akun Pengujian yang Tersedia (Password Default: `password123`)
* `admin` — Admin Sistem (`role-adm`)
* `pic` — PIC Keuangan Bagian Tata Usaha (`role-pic`)
* `3anggota` — Anggota SKI / Reviewer (`role-ang`)
* `ketua` — Ketua SKI / Koordinator (`role-ket`)
* `pimpinan` — Kepala BBPK Jakarta (`role-pim`)
* `itjen` — Auditor Itjen Kemenkes (`role-itj`)

## 4. Antrean Fitur Berikutnya
1. Komponen Layout Terpadu (`Sidebar`, `Header`, dan `Shell Dashboard`) berwana hijau teal khas BBPK Jakarta.
2. Modul Master Modul & Butir Indikator (CRUD data master instrumen pengawasan).
3. Modul Penjadwalan Periode SKI.
4. Modul Pengunggahan Eviden PIC dan Verifikasi Reviewer.