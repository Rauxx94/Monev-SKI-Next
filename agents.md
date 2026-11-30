# AGENTS.md — Panduan Utama Migrasi & Pengembangan MONEV SKI BBPK Jakarta

Dokumen ini adalah aturan wajib (*single source of truth*) bagi AI Coding Agent dalam memigrasikan aplikasi **MONEV SKI BBPK Jakarta** dari `@legacy-v3` (PHP Native + MySQL) ke arsitektur modern **Next.js (Frontend) + NestJS (Backend) + Prisma ORM + PostgreSQL**.

**PRINSIP UTAMA: LEGACY-FIRST PARITY (100% KESAMAAN FUNGSI, SKEMA, & DESAIN)**
Aplikasi target bukan produk baru dengan desain ulang, melainkan replika presisi dari `@legacy-v3` yang direfaktor ke dalam arsitektur modular modern. Dilarang mengubah palet warna, tata letak, istilah Bahasa Indonesia, struktur menu, alur kerja bisnis, maupun penamaan tabel dan kolom database lama.

---

## 1. Peta Direktori & Sumber Referensi

- **`@legacy-v3/` (Sumber Kebenaran Utama — READ-ONLY):**
  - `@legacy-v3/index.php` — Acuan mutlak struktur HTML, CSS, variabel warna, layout sidebar/header, kartu, tabel, badge status, modal, toast, dan event JavaScript.
  - `@legacy-v3/ajax.php` — Acuan mutlak seluruh daftar *action*/endpoint, parameter input, validasi logika bisnis, rumus perhitungan progres, dan struktur response JSON.
  - `@legacy-v3/includes/auth.php` & `@legacy-v3/includes/functions.php` — Acuan helper fungsi, pembatasan sesi, dan otorisasi peran.
  - `@legacy-v3/database/monev_ski.sql` — Acuan struktur 12 tabel, relasi, nama kolom, dan nilai status eksisting.
- **`@PROJECT_CONTEXT.md` & `@SKILLS.md`:** Acuan aturan domain proyek dan kamus skema.
- **`@MIGRATION_PLAN.md`:** Dokumen peta migrasi hasil audit Tahap 1 (pemetaan action legacy ke endpoint NestJS dan halaman Next.js).
- **`@frontend/`:** Aplikasi Next.js (App Router, TypeScript).
- **`@backend/`:** Aplikasi REST API NestJS (TypeScript, Prisma ORM, PostgreSQL).

---

## 2. Batasan Operasional & Guardrails

1. **Legacy Bersifat Read-Only:** Dilarang keras mengubah, menimpa, memindahkan, atau menghapus file apa pun di dalam `@legacy-v3/`.
2. **Keamanan Database Nyata:** Dilarang menjalankan perintah destruktif (`prisma migrate reset`, `DROP`, `TRUNCATE`), mengubah struktur tabel tanpa persetujuan, atau menjalankan *seeding* ke database PostgreSQL nyata tanpa izin eksplisit pengguna.
3. **Kerahasiaan Kredensial:** Dilarang membaca untuk ditampilkan, menyalin, atau mencetak isi file `.env`, password plaintext, maupun secret key ke dalam source code, log, atau output chat.
4. **Strict TypeScript & Anti-Bloat:**
   - Dilarang menggunakan tipe `any`; gunakan tipe yang dihasilkan Prisma atau class DTO eksplisit.
   - Jangan menambahkan library eksternal, abstraksi berlebihan, atau fitur di luar kebutuhan migrasi.
   - Jangan membuat folder atau file kosong (*placeholder*) hanya untuk memenuhi struktur direktori; buat file sesuai modul yang sedang dikerjakan.
5. **Integritas Fitur Eksisting:** Pertahankan halaman `/login`, `/profile`, serta modul `auth` yang sudah berjalan kecuali diperlukan penyesuaian terarah untuk integrasi RBAC.

---

## 3. Aturan Paritas Database (MySQL Legacy -> PostgreSQL)

Nama database (`monev_ski`), nama seluruh tabel, dan nama seluruh kolom dipertahankan **sama persis** dengan database legacy (`@legacy-v3/database/monev_ski.sql`), dengan penyesuaian teknis murni pada perbedaan dialek **MySQL ke PostgreSQL**:

1. **Identitas Tabel & Kolom (`@@map` / `@map`):**
   - Pertahankan nama asli ke-12 tabel (`units`, `roles`, `role_permissions`, `users`, `moduls`, `indikators`, `periodes`, `jadwal_moduls`, `evidens`, `reviews`, `rekomendasi_approvals`, `audit_logs`) beserta seluruh nama kolomnya.
   - Pertahankan nilai string status yang digunakan aplikasi lama (`Belum diunggah`, `Menunggu review`, `Perlu tindak lanjut`, `Selesai`, `Sesuai`, `Tidak Sesuai`, `Setuju`, `Disposisi`, `draf`, `terbit`).
2. **Konversi Tipe Data MySQL -> PostgreSQL:**
   - `TINYINT(1)` -> `Boolean` murni (`true`/`false`), bukan integer `0`/`1`.
   - `DATETIME` / `TIMESTAMP` -> `DateTime` (`TIMESTAMPTZ`), dengan evaluasi tenggat waktu mengacu pada zona waktu `Asia/Jakarta` (WIB).
   - `DECIMAL` -> `@db.Decimal(10, 2)` untuk kolom `ukuran_file_mb`.
   - `TEXT` -> `@db.Text` untuk kolom catatan panjang (`deskripsi_indikator`, `catatan_temuan`, `poin_rekomendasi`, `catatan_disposisi`).
3. **Perbedaan Sintaks & Perilaku Query:**
   - **Pencarian Case-Insensitive:** MySQL `LIKE` bersifat *case-insensitive*, sedangkan PostgreSQL sensitif huruf besar/kecil. Wajib tambahkan `mode: 'insensitive'` pada setiap filter `contains` di Prisma.
   - **Query Raw SQL (jika diperlukan):** Dilarang menggunakan *backtick* (`` ` ``) maupun fungsi khusus MySQL (`IFNULL`, `DATE_FORMAT`, `GROUP_CONCAT`); gunakan sintaks standar PostgreSQL (`COALESCE`, `TO_CHAR`, `STRING_AGG`).

---

## 4. Aturan Bisnis & Keamanan Domain (SRS MONEV SKI)

Seluruh aturan berikut wajib ditegakkan di **Backend** (bukan sekadar disembunyikan di antarmuka Frontend):

### A. Isolasi Hak Akses 6 Peran (RBAC)
Sistem memiliki tepat 6 peran: `PIC`, `Anggota SKI`, `Ketua SKI`, `Pimpinan`, `Itjen`, dan `Admin`. `Admin` dengan ID role `role-adm` adalah **Super Admin sistem** dan mendapat akses penuh ke seluruh fitur serta data, termasuk eviden dan approval. Keistimewaan ini melekat pada role Admin yang sudah ada; bukan role ketujuh. Catat seluruh mutasi Admin dalam audit trail yang immutable.
- **Admin (`role-adm`):** Akses penuh untuk mengelola serta membaca seluruh data dan fitur sistem. Data `audit_logs` tetap hanya dapat dibaca dan tidak boleh diubah atau dihapus oleh role mana pun.
- **Itjen:** Hanya memiliki akses baca (`GET` / *read-only*) pada repositori eviden per modul dan log audit. **Tidak menerima** informasi/metrik progres pada dashboard.
- **PIC:** Hanya dapat melihat tagihan, mengunggah eviden, dan menindaklanjuti revisi milik **unit kerjanya sendiri** (`id_unit`).
- **Anggota SKI:** Mengelola master modul/template dan melakukan review *cross-check* indikator beserta catatan temuan.
- **Ketua SKI:** Mengelola modul/template, mengatur jadwal & periode, melakukan verifikasi akhir, approval satuan maupun massal (*bulk approval*) per modul, merumuskan poin rekomendasi untuk Pimpinan, dan mengekspor laporan akhir.
- **Pimpinan:** Memantau dashboard progres seluruh unit, meninjau rekomendasi Ketua SKI (otomatis mengubah `is_dilihat_pimpinan = true` beserta timestamp saat dibuka), memberikan keputusan `Setuju` atau `Disposisi` (mengembalikan berkas ke review SKI), dan mengekspor laporan akhir.

### B. Integritas Alur Kerja & Perbaikan Keamanan Legacy
1. **Aturan Dashboard (`RF-25`):** Dashboard dilarang menampilkan status approval, dan peran `Itjen` tidak menerima metrik progres dashboard.
2. **Penguncian Otomatis Tenggat (`RF-11`):** Backend wajib memblokir unggah, ubah, atau hapus eviden dari PIC apabila waktu server saat ini (WIB) telah melewati `tenggat_unggah` atau `is_locked = true` pada `jadwal_moduls` (kecuali alur tindak lanjut revisi yang sah).
3. **Versioning Eviden Non-Destruktif:** Saat PIC mengunggah perbaikan (tindak lanjut revisi), sistem **wajib membuat record baru dengan `versi + 1`** dan mempertahankan file fisik versi lama di penyimpanan untuk keperluan audit. Dilarang menimpa atau menghapus (`unlink`) file versi sebelumnya.
4. **Validasi Upload & Download (`RF-10`, `RNF-05`):**
   - Ukuran maksimal **50 MB** per berkas.
   - Validasi ekstensi **dan** *MIME type / magic bytes* asli file (hanya izinkan PDF, Excel `.xls/.xlsx`, dan Word `.doc/.docx`).
   - Endpoint download wajib memvalidasi izin akses user sebelum mengirim file; jangan mempercayai *path* mentah dari client.
5. **Audit Trail Immutable (`RF-27`, `RNF-03`):** Catat otomatis setiap mutasi data (`POST`, `PUT`, `PATCH`, `DELETE`) dan perubahan hak akses ke tabel `audit_logs` (`id_user`, `role_saat_aksi`, `jenis_aksi`, `objek_target`, `ip_address`, `timestamp_aktivitas`). Jangan pernah menyediakan endpoint untuk mengubah atau menghapus isi `audit_logs`.

---

## 5. Standar Replikasi Frontend (`@frontend` — Next.js App Router)

### Struktur Direktori Target Frontend
```text
frontend/
├── public/
│   └── assets/images/          # Salinan aset gambar dari legacy-v3/assets/images/
└── src/
    ├── app/
    │   ├── globals.css         # Ekstraksi variabel :root, palet warna hijau, dan class CSS legacy
    │   ├── layout.tsx          # Root layout & font configuration
    │   ├── login/              # Halaman autentikasi (NIP/Username & password)
    │   └── (app)/              # Route group terproteksi dengan Sidebar & Header utama
    │       ├── layout.tsx      # Shell utama (Sidebar dinamis + Topbar sesuai legacy)
    │       ├── page.tsx        # Dashboard real-time sesuai cakupan peran
    │       ├── profile/        # Profil pengguna
    │       ├── modules/        # Master Modul, Template & Indikator
    │       ├── schedules/      # Penjadwalan & Siklus Pengawasan
    │       ├── evidence/       # Upload & Manajemen Eviden (PIC)
    │       ├── repository/     # Repositori Eviden Read-Only (Itjen)
    │       ├── reviews/        # Review Cross-Check Indikator (Anggota SKI)
    │       ├── approvals/      # Approval Ketua SKI & Approval/Disposisi Pimpinan
    │       ├── reports/        # Ekspor Laporan Akhir (PDF & Excel)
    │       ├── audit/          # Halaman Audit Trail Read-Only
    │       ├── users/          # Manajemen Pengguna & Unit
    │       └── permissions/    # Matriks Hak Akses per Peran (Admin)
    ├── components/
    │   ├── layout/             # Sidebar.tsx, Topbar.tsx, Breadcrumb.tsx, RoleBadge.tsx
    │   ├── ui/                 # Modal.tsx, Toast.tsx, StatusBadge.tsx, DataTable.tsx, ProgressBar.tsx, EmptyState.tsx
    │   ├── dashboard/          # Grafik capaian indikator & ringkasan unit
    │   ├── modules/            # Form modul, builder indikator, status draf/terbit
    │   ├── evidence/           # FileManager (Mode List & Folder), UploadModal, RevisionHistory
    │   ├── reviews/            # Checklist cross-check & form catatan temuan
    │   └── approvals/          # BulkApprovalTable, RekomendasiForm, DisposisiModal
    ├── lib/                    # api.ts (HTTP client wrapper), auth.ts, permissions.ts
    └── types/                  # Definisi interface TypeScript sesuai response API


    backend/
├── prisma/
│   ├── schema.prisma               # Definisi 12 model PostgreSQL (selaras dengan monev_ski.sql)
│   ├── migrations/                 # Riwayat migrasi Prisma
│   └── seed.ts                     # Seeder 6 role, matriks role_permissions, unit, & akun default
├── uploads/                        # Penyimpanan file lokal (di-ignore di .gitignore)
│   ├── evidens/                    # Dokumen bukti unggahan PIC (PDF, Word, Excel)
│   └── templates/                  # Dokumen referensi template modul dari SKI
└── src/
    ├── main.ts                     # Entry point: global ValidationPipe, CORS, prefix API
    ├── app.module.ts               # Root module yang mengimpor seluruh domain module & global guards/interceptors
    ├── prisma/
    │   ├── prisma.module.ts        # Global module untuk koneksi database
    │   └── prisma.service.ts       # Wrapper PrismaClient (lifecycle hooks)
    ├── common/
    │   ├── decorators/
    │   │   ├── current-user.decorator.ts       # Ekstrak payload user dari JWT request
    │   │   ├── require-permission.decorator.ts # Metadata izin (@RequirePermission('menu', 'can_view'))
    │   │   └── roles.decorator.ts              # Metadata peran (@Roles('Ketua SKI', ...))
    │   ├── guards/
    │   │   ├── jwt-auth.guard.ts               # Validasi token autentikasi
    │   │   ├── roles.guard.ts                  # Validasi peran ketat (isolasi Admin & Itjen)
    │   │   └── permissions.guard.ts            # Validasi dinamis ke tabel role_permissions
    │   ├── interceptors/
    │   │   └── audit-log.interceptor.ts        # Pencatat otomatis mutasi data ke audit_logs
    │   ├── filters/
    │   │   └── http-exception.filter.ts        # Format response error JSON yang seragam
    │   └── utils/
    │       └── file-validator.util.ts          # Validasi ukuran 50 MB & magic bytes/MIME asli
    ├── auth/
    │   ├── auth.module.ts
    │   ├── auth.controller.ts      # POST /auth/login, POST /auth/logout, GET /auth/me
    │   ├── auth.service.ts         # Verifikasi NIP/username, bcrypt, & generate JWT + permissions
    │   ├── jwt.strategy.ts
    │   └── dto/
    │       └── login.dto.ts
    ├── users/
    │   ├── users.module.ts
    │   ├── users.controller.ts     # CRUD akun pengguna & profil sendiri
    │   ├── users.service.ts
    │   └── dto/
    │       ├── create-user.dto.ts
    │       └── update-user.dto.ts
    ├── roles/
    │   ├── roles.module.ts
    │   ├── roles.controller.ts     # Daftar 6 peran sistem
    │   └── roles.service.ts
    ├── permissions/
    │   ├── permissions.module.ts
    │   ├── permissions.controller.ts   # GET & PATCH matriks hak akses per peran (Admin)
    │   ├── permissions.service.ts
    │   └── dto/
    │       └── update-permission.dto.ts
    ├── units/
    │   ├── units.module.ts
    │   ├── units.controller.ts     # CRUD unit kerja/departemen
    │   ├── units.service.ts
    │   └── dto/
    │       └── unit.dto.ts
    ├── periods/
    │   ├── periods.module.ts
    │   ├── periods.controller.ts   # CRUD periode (Bulanan, Triwulan, Semester, Tahunan)
    │   ├── periods.service.ts
    │   └── dto/
    │       └── period.dto.ts
    ├── modules/
    │   ├── modules.module.ts
    │   ├── modules.controller.ts   # CRUD master modul, upload file_referensi, publish draf->terbit
    │   ├── modules.service.ts
    │   └── dto/
    │       ├── create-module.dto.ts
    │       └── update-module.dto.ts
    ├── indicators/
    │   ├── indicators.module.ts
    │   ├── indicators.controller.ts    # CRUD butir indikator penilaian & nomor urut per modul
    │   ├── indicators.service.ts
    │   └── dto/
    │       └── indicator.dto.ts
    ├── schedules/
    │   ├── schedules.module.ts
    │   ├── schedules.controller.ts # Penjadwalan modul, tenggat_unggah, mulai_penilaian, & lock/unlock
    │   ├── schedules.service.ts
    │   └── dto/
    │       └── schedule.dto.ts
    ├── evidence/
    │   ├── evidence.module.ts
    │   ├── evidence.controller.ts  # Upload eviden, list/folder view, riwayat versi, download aman, & repositori Itjen
    │   ├── evidence.service.ts     # Cek auto-lock tenggat, versioning non-destruktif, & filter unit PIC
    │   └── dto/
    │       ├── upload-evidence.dto.ts
    │       └── query-evidence.dto.ts
    ├── reviews/
    │   ├── reviews.module.ts
    │   ├── reviews.controller.ts   # Checklist cross-check indikator & catatan temuan Anggota SKI
    │   ├── reviews.service.ts      # Transaksi simpan review + ubah status_eviden (Selesai / Perlu tindak lanjut)
    │   └── dto/
    │       └── create-review.dto.ts
    ├── approvals/
    │   ├── approvals.module.ts
    │   ├── approvals.controller.ts # Single/bulk approval Ketua SKI, rekomendasi, mark-as-read, & keputusan Pimpinan
    │   ├── approvals.service.ts    # Transaksi approval, tracking is_dilihat_pimpinan, & alur disposisi kembali ke SKI
    │   └── dto/
    │       ├── ketua-approval.dto.ts
    │       ├── bulk-approval.dto.ts
    │       └── pimpinan-decision.dto.ts
    ├── dashboard/
    │   ├── dashboard.module.ts
    │   ├── dashboard.controller.ts # Statistik real-time sesuai cakupan role (blokir metrik progres untuk Itjen)
    │   └── dashboard.service.ts    # Kalkulasi capaian indikator & progres unit (tanpa status approval)
    ├── reports/
    │   ├── reports.module.ts
    │   ├── reports.controller.ts   # Ekspor laporan akhir PDF bertanda tangan & matriks Excel (.xlsx)
    │   └── reports.service.ts
    └── audit/
        ├── audit.module.ts
        ├── audit.controller.ts     # GET /audit-logs (read-only dengan filter tanggal, user, & aksi; tanpa PUT/DELETE)
        ├── audit.service.ts
        └── dto/
            └── query-audit.dto.ts