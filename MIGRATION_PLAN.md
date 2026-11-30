# Rencana Migrasi MONEV SKI — Audit Tahap 1

**Status:** Audit Tahap 1 disetujui. Sprint 1 (guard, audit, dan design system) serta Sprint 2 (data master dan penjadwalan) telah diimplementasikan dan divalidasi secara lokal. Tidak ada server, migrasi database, atau seeding yang dijalankan.

## 1. Tujuan dan aturan kerja

Target adalah aplikasi Next.js App Router + NestJS REST API + Prisma + PostgreSQL yang mempertahankan pengalaman, istilah, alur, dan skema legacy sejauh didukung bukti sumber. Folder `legacy-v3/` diperlakukan read-only.

Audit Tahap 1 hanya membaca file workspace. Pada sprint fondasi sesudah persetujuan, validasi build/lint/test dijalankan secara lokal tanpa menyalakan server atau menghubungi database. Tidak ada migrasi skema atau seeding. Dump SQL legacy memuat data baris selain DDL; data tersebut tidak disalin ke dokumen ini.

## 2. Sumber yang diperiksa dan keterbatasan

| Sumber | Temuan |
|---|---|
| `agents.md` root (instruksi proyek yang tersedia) | Menetapkan paritas legacy, perlindungan database, dan larangan Admin Super Admin. |
| `PROJECT_CONTEXT.md` dan `SKILLS.md` | Menjelaskan stack, akun pengujian, daftar entitas target, alur status, dan pola kode. Keduanya tidak sepenuhnya sama dengan DDL serta seed yang ada. |
| `legacy-v3/index.php`, `ajax.php`, `includes/auth.php`, `includes/functions.php`, `config/database.php` (keberadaan file saja), `database/monev_ski.sql`, `database/schema.sql` | Menjadi acuan UI, action, helper, DDL, dan ketidaksesuaian data/schema. File konfigurasi koneksi tidak dibaca untuk menghindari paparan kredensial. SQL digunakan hanya sebagai referensi, tidak dijalankan. |
| `frontend/src/` | Saat ini berisi login, halaman awal/dashboard, profil, layout root, dan CSS global; belum ada shell navigasi legacy atau halaman modul bisnis lainnya. |
| `backend/src/`, `backend/src/prisma/schema.prisma`, `backend/package.json` | Saat ini terdapat Nest app, Prisma service/module, dan auth/profile. Belum ada controller/service domain migrasi lainnya. |

**Path yang perlu diseragamkan:** instruksi menyebut `AGENTS.md` dan `backend/prisma/schema.prisma`, tetapi yang tersedia adalah `agents.md` (nama file pada Windows tidak peka kapitalisasi) dan `backend/src/prisma/schema.prisma`. Direktori `backend/prisma/` serta migration Prisma tidak ditemukan. Path seed di `package.json` telah diperbaiki agar menunjuk ke `src/prisma/seed.ts`.

**Database aktif belum diverifikasi.** Kesimpulan skema di dokumen ini membandingkan file SQL dan Prisma yang ada, bukan hasil introspeksi PostgreSQL fisik.

## 3. Ringkasan kondisi saat ini

### Frontend

- Halaman yang ada: `/login`, `/`, `/profile`, `/units`, `/periods`, `/modules`, dan `/schedules`.
- Login mempertahankan identitas dan warna split-screen legacy serta memiliki akses cepat akun uji.
- Shortcut Administrator telah disamakan dengan username pada seed; `PROJECT_CONTEXT.md` masih perlu diperiksa agar daftar akun uji konsisten.
- App shell mengambil profil/izin dari backend, menampilkan menu legacy per izin, dan memberi penanda "Belum tersedia" pada menu yang endpoint/halamannya belum dibangun.
- Kartu dashboard statis dan teks approval telah diganti dengan keadaan kosong yang jujur. Dashboard belum memakai endpoint metrik.
- `/profile` sudah berkomunikasi dengan endpoint auth profil.
- App shell menggunakan sidebar/topbar responsif, identitas pengguna, navigasi mobile, dan pemeriksaan izin halaman; route yang tersedia mencakup Dashboard, Modul, Unit, Periode, dan Jadwal.
- `globals.css` memuat palet warna dan class utama shell/form/tabel legacy. Logo Kemenkes dari legacy disalin ke `frontend/public/assets/images/`.

### Backend

- Ada Prisma connection service/module dan endpoint login, `GET /auth/profile`, `PUT /auth/profile`. Login/profil kini menyertakan map izin dari `role_permissions`; `role-adm` mendapat semua flag sesuai keputusan pengguna.
- `main.ts` mengaktifkan CORS, port 3001, dan global `ValidationPipe`; `JwtAuthGuard`, `PermissionsGuard`, serta `AuditLogInterceptor` terpasang global.
- Login JWT memakai bcrypt; frontend menyimpan token di `localStorage`.
- Modul API data master untuk units, periods, modules, indicators, dan schedules sudah tersedia dengan DTO tervalidasi, pengecekan role_permissions, pencatatan audit mutasi, serta validasi tanggal WIB.
- Upload template modul disimpan di `backend/uploads/templates/`; PIC hanya dapat mengambil modul berstatus `terbit` pada unitnya melalui endpoint modul tersedia.
- Belum dibuat endpoint Upload Eviden, Review, Approval, Dashboard, Repositori, Laporan, Pengguna, Hak Akses, atau Audit Trail.

## 4. Inventaris UI legacy

### Menu utama

| Grup | Menu | Kode layar |
|---|---|---|
| Utama | Dashboard | `dash` |
| Pengawasan | Master Modul & Template; Upload Eviden; Monitoring Upload; Repositori Eviden | `mod`, `upl`, `mon`, `rep` |
| Verifikasi | Review & Cross-check; Approval Pimpinan | `rev`, `apm` |
| Pelaporan | Ekspor Laporan | `exp` |
| Sistem | Audit Trail; Pengguna & Peran; Hak Akses | `aud`, `usr`, `hak` |
| Akun | Profil | `prof` (dibuka dari identitas pengguna, bukan item grup utama) |

Render utama di `index.php` mencakup dashboard, katalog/workspace modul, upload, monitoring, repositori, review/approval Ketua, approval Pimpinan, ekspor, audit, pengguna, hak akses, dan profil. UI juga memiliki modal generik, toast, viewer dokumen layar penuh, pratinjau PDF/DOCX/XLSX/link, tabel/kartu, pencarian/filter, tampilan folder/list, riwayat versi, serta navigasi mobile.

### Identitas desain

- Login split-screen hijau `#087066`, panel putih, aksen `#0a8f83`, `#075e57`, dan mint `#5eead4`.
- Shell legacy memakai sidebar mint, topbar, konten utama, badge status, kartu/tabel, modal, dan toast.
- Logo Kemenkes dan BBPK tersedia pada `frontend/public/assets/images/` sebagai salinan aset dari legacy.
- Beberapa preview/export memakai library dari CDN. Ketergantungan dan perilaku offline perlu diputuskan saat mengimplementasikan fitur terkait.

## 5. Inventaris action AJAX dan target API

Terdapat 35 blok pemeriksaan `action` dan 35 nama action unik: satu blok menerima alias `upload_template` dan `add_template`, sedangkan `save_edited_document` dideklarasikan dua kali. Endpoint di kolom kanan adalah **kontrak yang diusulkan**, bukan endpoint yang sudah ada.

| Legacy action | Fungsi dan UI | Target route/API (usulan) | Izin domain legacy / catatan |
|---|---|---|---|
| `login` | Login manual atau pemilihan akun demo | `POST /auth/login` (sudah ada) | Legacy tetap memverifikasi password hash; `demo_role` memetakan akun/alias demo, bukan alasan untuk melewati autentikasi di produksi. |
| `init_data` | Memuat user, permissions, modul, indikator, eviden, rekomendasi, audit, users, units, roles | Pecah menjadi `GET /dashboard`, `/modules`, `/indicators`, `/schedules`, `/evidence`, `/approvals`, `/audit-logs`, `/users`, `/units`, `/roles`, `/permissions` | Hindari satu response monolitik. Terapkan scope unit PIC dan aturan Itjen/Admin pada setiap query. |
| `update_module_status` | Ubah draf/terbit | `PATCH /modules/:id/status` | Kode mengubah tabel `modules` dan `moduls`; `modules` adalah tabel paralel/legacy drift. |
| `save_indicator_config` | Tambah/ubah konfigurasi indikator | `POST/PATCH /modules/:id/indicators/:indicatorId?` | Tim SKI/Admin; input handler memaksa `input_type='file'`, meski UI menyediakan tipe lain. |
| `delete_indicator` | Hapus indikator | `DELETE /indicators/:id` | Menghapus data turunan; perlu transaksi dan konfirmasi dampak. |
| `create_modul` | Buat modul draf dan template opsional | `POST /modules` | `mod:t`; upload template legacy maksimum 35 MB dan ekstensi lebih luas daripada upload eviden. |
| `update_modul` | Ubah modul dan sekaligus buat/perbarui jadwal/periode | `PATCH /modules/:id` dan `POST/PATCH /schedules` | Perlu pemisahan modul/jadwal dengan transaksi yang menjaga perilaku publish legacy. |
| `upload_template` / `add_template` | Tambah template, metadata multi-template disimpan sebagai JSON dan `file_referensi` | `POST /modules/:id/templates` | `mod:u/t`; file fisik dan JSON template perlu konsistensi transaksi serta validasi. |
| `delete_template` | Hapus satu/semua template dan file lokal | `DELETE /modules/:id/templates/:templateId` | Legacy menghapus file fisik; strategi arsip/penghapusan perlu disepakati. |
| `delete_modul` | Hapus modul beserta jadwal, indikator, eviden, review, rekomendasi | `DELETE /modules/:id` | Operasi destruktif berantai; butuh kebijakan retensi dan audit sebelum migrasi. |
| `clear_module_indicators` | Kosongkan indikator/eviden/review modul | `DELETE /modules/:id/indicators` atau operasi domain khusus | Operasi massal destruktif; perlu konfirmasi/soft-delete atau larangan. |
| `create_indikator` | Tambah indikator | `POST /modules/:id/indicators` | Handler juga mencoba sinkronisasi ke tabel duplikat `indicators`. |
| `update_indikator` | Ubah indikator | `PATCH /indicators/:id` | Hanya menerima `file` sebagai tipe konfigurasi pada cabang konfigurasi. |
| `delete_indikator` | Jalur penghapusan indikator kedua, berbeda dari action `delete_indicator` di atas | `DELETE /indicators/:id` | Menghapus eviden/review dalam transaksi, lalu menghapus indikator dan mencoba sinkronisasi ke tabel duplikat. |
| `create_user` | Buat akun dan hash password | `POST /users` | `usr:t`; PIC dapat memiliki `id_unit`; password tidak boleh dikembalikan API. |
| `update_user` | Ubah profil admin, role, unit, status, password | `PUT /users/:id` | `usr:u`; perubahan role/unit/status/password perlu audit. |
| `update_user_role` | Ubah role dan/atau unit | `PATCH /users/:id/role` | `usr:u`; role selain PIC melepas unit pada kode legacy. |
| `toggle_user_status` | Aktif/nonaktif akun | `PATCH /users/:id/status` | `usr:u`; validasi status eksplisit dan audit. |
| `delete_user` | Hapus atau nonaktifkan jika ada riwayat | `DELETE /users/:id` | `usr:h`; riwayat eviden/review/audit memaksa nonaktif, tidak menghapus. |
| `update_profile` | Ubah nama, username terbatas, password dengan verifikasi sandi lama | `PUT /auth/profile` (sudah ada, kontrak perlu disamakan) | Legacy hanya Admin boleh ubah username sendiri; validasi minimum password legacy berbeda dari implementasi saat ini. |
| `upload_eviden` | Upload file, tautan, atau isian angka/biner/risiko/PBJ; cek jadwal lock | `POST /evidence` | `upl:t`; scoped PIC/unit; maksimum 50 MB untuk berkas eviden; versi lama justru ditimpa/dihapus di legacy. |
| `save_edited_document` (pertama) | Mengembalikan 403: simpan hasil edit dinonaktifkan | Tidak dipetakan sebagai fitur aktif | Cabang ini selalu `exit`; fitur harus dianggap nonaktif. |
| `save_edited_document` (kedua, tidak tercapai) | Versi lama menyimpan DOCX/XLSX, mengubah versi, menghapus review dan file lama | Jika disetujui: `PUT /evidence/:id/document` | Tidak tercapai akibat handler 403 sebelumnya; juga bertentangan dengan versioning non-destruktif. |
| `delete_eviden` | Hapus record eviden, review, dan file lokal | `DELETE /evidence/:id` | `upl:h/u/t`; perlu cek kepemilikan/unit, lock, role, dan retensi audit. |
| `log_view_eviden` | Catat lihat modul/eviden, deduplikasi 2 menit | Event audit internal pada endpoint baca | Jangan sediakan endpoint audit generik yang menerima aksi/target arbitrary dari browser. |
| `log_download_template` | Catat unduhan template | Audit internal saat endpoint download template dipakai | Perlu endpoint download dengan pemeriksaan izin. |
| `submit_review` | Simpan beberapa review dan ubah status eviden dalam transaksi | `POST /reviews` atau `POST /reviews/bulk` | `rev:u/s`; transisi status harus divalidasi server-side. |
| `approve_ketua` | Kembalikan eviden, finalisasi satu/bulk/modul, atau kirim rekomendasi | `POST /approvals/chair`, `/approvals/chair/bulk`, `/approvals/recommendations` | `rev:u/s` atau `apr:s`; action menggabungkan beberapa use case berbeda. |
| `bulk_approve_pic_to_pimpinan` | Update status banyak eviden dan upsert rekomendasi modul | `POST /approvals/chair/bulk-to-leader` | Hanya `ang`/`ket` pada kode; query mengambil `id_jadwal` dari `moduls`, padahal kolom itu tidak ada pada DDL. |
| `approval_pimpinan` | Tandai rekomendasi dilihat, bulk/single setuju, tolak, atau disposisi/revisi | `PATCH /approvals/recommendations/:id/seen`, `POST /approvals/leader/decision`, `POST /approvals/leader/bulk` | `apm:s`; perlu transaksi, state transition dan audit. |
| `update_permission` | Ubah satu kemampuan menu-per-role | `PATCH /permissions/:roleId/:menu` | `hak:u`; allowlist kolom aksi dan audit perubahan wajib. |
| `export_modul_itjen` | JSON ringkasan modul/indikator/rekomendasi dan URL Google Form | `GET /reports/modules/:id/itjen` | Perizinan ekspor; endpoint mengambil data lintas tabel dan mencatat audit. |
| `export_modul_csv` | Ekspor laporan CSV | `GET /reports/modules/:id.csv` | Query merujuk `kode_modul`, `kategori`, `nomor_indikator`, `target_bobot`, `satuan` yang tidak ada pada DDL utama. |
| `export_evidens_zip` | Paket ZIP eviden; dapat mengambil dokumen dari Google Drive dan mengonversi format | `GET /reports/modules/:id/evidence.zip` | Akses perlu berdasarkan role dan modul; integrasi remote/conversi perlu keputusan serta batas timeout/ukuran. |
| `download_eviden` | Unduh lokal/Google Drive, format alternatif/PDF | `GET /evidence/:id/download` | Legacy memeriksa login tetapi tidak melakukan pemeriksaan role/unit pada record sebelum mengirim; target harus memberi otorisasi sebelum download. |

`logout.php` adalah endpoint terpisah di luar action AJAX. Login Google di UI hanya menampilkan toast “dalam tahap pengembangan”; bukan OAuth aktif.

## 6. Pemetaan tabel dan konflik skema

`monev_ski.sql` berisi **16 CREATE TABLE**, bukan hanya 12: 12 tabel legacy inti serta `indicators`, `modules`, `submissions`, dan `submission_items`. Dua tabel pertama merupakan duplikat model lama (`indikators`/`moduls`) yang memang disentuh sinkronisasi legacy; dua tabel submission tidak terlihat menjadi sumber alur utama pada action yang ditelusuri. `database/schema.sql` adalah snapshot lebih lama dan tidak identik dengan `monev_ski.sql`.

| Tabel inti | Kolom/bentuk legacy SQL | Bentuk Prisma saat ini | Selisih utama |
|---|---|---|---|
| `units` | `id_unit`, `nama_unit` | Sama, plus relasi | `kode_unit` diminta `SKILLS.md`, tidak ada di dua SQL dan Prisma. |
| `roles` | `id_role`, `nama_role` | Sama, plus relasi | `deskripsi` diminta `SKILLS.md`, tidak ada di DDL utama/Prisma. |
| `role_permissions` | id role/menu + enam flag `tinyint(1)` | Kolom ada sebagai nullable Boolean | Sebaiknya tetapkan nullability/constraint dan unique role-menu setelah pemeriksaan data. |
| `users` | id, username, hash, nama, role, unit, status | Semua kolom inti + `created_at` | `created_at` tidak ada di DDL legacy; `updated_at` diminta `SKILLS.md` tetapi tidak ada di Prisma/DDL. |
| `moduls` | id, nama, jenis template, file ref, status template, unit PIC, module_type, status, threshold | Kolom inti ada | DDL memakai VARCHAR untuk jenis/status template dan enum untuk `module_type`/`status`; Prisma memakai String. `kode_modul`, `deskripsi`, `created_at` pada kamus SKILLS tidak ada di DDL/Prisma. |
| `indikators` | id, modul, deskripsi text, urut, enum input_type, guide notes, mandatory | Kolom inti ada | `input_type` tidak dibatasi enum pada Prisma; teks panjang belum diberi `@db.Text`. `bobot`, `pernyataan_indikator`, `petunjuk_teknis` di kamus SKILLS tidak ada pada DDL legacy ini. |
| `periodes` | id, nama, siklus, tahun | Sama | `tanggal_mulai`, `tanggal_selesai`, `status_aktif` di SKILLS tidak ada pada DDL/Prisma. |
| `jadwal_moduls` | id periode/modul, tenggat, mulai penilaian, lock | Kolom inti sama | Prisma menggunakan `Timestamp(6)`; target instruksi menghendaki `Timestamptz` dan evaluasi zona `Asia/Jakarta`. SKILLS memakai nama alternatif `batas_waktu_unggah`/`status_kunci`. |
| `evidens` | id jadwal/indikator/user, nama/path, ukuran `decimal(6,2)`, format, versi, status kode, waktu, nilai | Kolom inti sama | SKILLS meminta `decimal(10,2)`; Prisma saat ini `decimal(6,2)`. SKILLS menamai beberapa kolom berbeda. |
| `reviews` | status kesesuaian, catatan temuan, reviewer, waktu | Kolom inti sama | SKILLS menambah `saran_perbaikan` dan memakai nama kolom/status yang berbeda; DDL utama tidak memilikinya. |
| `rekomendasi_approvals` | rekomendasi, status Ketua, dilihat/waktu, keputusan Pimpinan, catatan/waktu | Kolom inti sama | DDL memakai status legacy (`Disetujui`, `Menunggu`, `Disposisi`); SKILLS menggunakan nama dan enum/status berbeda (`PENDING`, `APPROVED`, dll). Teks panjang perlu `@db.Text`. |
| `audit_logs` | user/role/aksi/objek/IP/timestamp | Kolom inti sama | DDL utama `id_user` wajib; SKILLS mengizinkan nullable dan mendefinisikan struktur `aksi/tabel_terkait/id_rekaman/detail_perubahan` yang berbeda. |

`backend/src/prisma/schema.prisma` telah diselaraskan pada file terhadap baseline legacy dan keputusan target:

- Kolom waktu sekarang memakai `@db.Timestamptz(6)` sesuai target; nilai legacy `DATETIME` tetap memerlukan keputusan/konversi interpretasi WIB sebelum migrasi data.
- `ukuran_file_mb` diubah menjadi `Decimal(10,2)` sesuai spesifikasi target, berbeda sengaja dari DDL legacy `Decimal(6,2)`.
- Nullability di file Prisma diselaraskan dengan DDL untuk kolom yang sebelumnya berbeda, termasuk timestamp audit/review/upload dan versi/status eviden.
- Kolom panjang diberi anotasi `@db.Text`; `indikators.input_type` tetap `String?` agar tidak membuat enum PostgreSQL baru, sehingga nilai harus divalidasi di DTO/domain.
- Kolom `users.created_at` yang tidak ada di DDL dan default UUID DB yang tidak ada di DDL telah dihapus dari model. Service pembuat record harus mengirim ID eksplisit.
- Perubahan hanya pada file model. Tidak ada migration Prisma atau perubahan database fisik.

### Inventaris kolom DDL untuk 12 tabel kanonis

Kolom berikut diambil dari definisi tabel pada `monev_ski.sql`, bukan dari data INSERT. `PK` = primary key; `FK` = foreign key; `?` = nullable.

| Tabel | Kolom DDL MySQL |
|---|---|
| `units` | `id_unit VARCHAR(36) PK NOT NULL`; `nama_unit VARCHAR(100) NOT NULL` |
| `roles` | `id_role VARCHAR(36) PK NOT NULL`; `nama_role VARCHAR(50) NOT NULL` |
| `role_permissions` | `id_permission VARCHAR(36) PK NOT NULL`; `id_role VARCHAR(36) FK NOT NULL`; `menu_fitur VARCHAR(50) NOT NULL`; `can_view`, `can_create`, `can_edit`, `can_delete`, `can_download`, `can_approve TINYINT(1) DEFAULT 0` (nullable) |
| `users` | `id_user VARCHAR(36) PK NOT NULL`; `nip_username VARCHAR(50) UNIQUE NOT NULL`; `password_hash VARCHAR(255) NOT NULL`; `nama_lengkap VARCHAR(150) NOT NULL`; `id_role VARCHAR(36) FK NOT NULL`; `id_unit VARCHAR(36) FK ?`; `status_aktif TINYINT(1) DEFAULT 1` (nullable) |
| `moduls` | `id_modul VARCHAR(36) PK NOT NULL`; `nama_modul VARCHAR(150) NOT NULL`; `jenis_template VARCHAR(30) DEFAULT 'ind' NOT NULL`; `file_referensi VARCHAR(255) ?`; `status_template VARCHAR(20) DEFAULT 'draf' NOT NULL`; `id_unit_pic VARCHAR(36) FK NOT NULL`; `module_type ENUM('checklist','metrics_data','document_verification') DEFAULT 'checklist' ?`; `status ENUM('draf','terbit') DEFAULT 'terbit' ?`; `scoring_threshold DECIMAL(5,2) ?` |
| `indikators` | `id_indikator VARCHAR(36) PK NOT NULL`; `id_modul VARCHAR(36) FK NOT NULL`; `deskripsi_indikator TEXT NOT NULL`; `nomor_urut INT NOT NULL DEFAULT 1`; `input_type ENUM('file','binary_score','numeric','risk_scale','pbj_matrix') DEFAULT 'file' ?`; `guide_notes VARCHAR(255) ?`; `is_mandatory TINYINT(1) DEFAULT 1 ?` |
| `periodes` | `id_periode VARCHAR(36) PK NOT NULL`; `nama_periode VARCHAR(100) NOT NULL`; `siklus VARCHAR(30) NOT NULL`; `tahun INT NOT NULL` |
| `jadwal_moduls` | `id_jadwal VARCHAR(36) PK NOT NULL`; `id_periode VARCHAR(36) FK NOT NULL`; `id_modul VARCHAR(36) FK NOT NULL`; `tenggat_unggah DATETIME NOT NULL`; `mulai_penilaian DATETIME NOT NULL`; `is_locked TINYINT(1) DEFAULT 0 ?` |
| `evidens` | `id_eviden VARCHAR(36) PK NOT NULL`; `id_jadwal VARCHAR(36) FK NOT NULL`; `id_indikator VARCHAR(36) FK NOT NULL`; `id_user_pic VARCHAR(36) FK NOT NULL`; `nama_file VARCHAR(255) NOT NULL`; `path_file TEXT NOT NULL`; `ukuran_file_mb DECIMAL(6,2) NOT NULL`; `format_file VARCHAR(30) NOT NULL`; `versi INT NOT NULL DEFAULT 1`; `status_eviden VARCHAR(30) DEFAULT 'u' NOT NULL`; `waktu_unggah DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP`; `nilai_isian TEXT ?` |
| `reviews` | `id_review VARCHAR(36) PK NOT NULL`; `id_eviden VARCHAR(36) FK NOT NULL`; `id_user_reviewer VARCHAR(36) FK NOT NULL`; `status_kesesuaian VARCHAR(20) NOT NULL`; `catatan_temuan TEXT ?`; `waktu_review DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` |
| `rekomendasi_approvals` | `id_rekomendasi VARCHAR(36) PK NOT NULL`; `id_jadwal VARCHAR(36) FK NOT NULL`; `id_modul VARCHAR(36) FK NOT NULL`; `id_ketua_ski VARCHAR(36) FK NOT NULL`; `id_pimpinan VARCHAR(36) FK ?`; `poin_rekomendasi TEXT NOT NULL`; `status_approval_ketua VARCHAR(30) DEFAULT 'Disetujui' NOT NULL`; `is_dilihat_pimpinan TINYINT(1) DEFAULT 0 ?`; `waktu_dilihat_pimpinan DATETIME ?`; `keputusan_pimpinan VARCHAR(30) DEFAULT 'Menunggu' ?`; `catatan_disposisi TEXT ?`; `waktu_keputusan DATETIME ?` |
| `audit_logs` | `id_log VARCHAR(36) PK NOT NULL`; `id_user VARCHAR(36) FK NOT NULL`; `role_saat_aksi VARCHAR(50) NOT NULL`; `jenis_aksi VARCHAR(100) NOT NULL`; `objek_target VARCHAR(200) NOT NULL`; `ip_address VARCHAR(45) NOT NULL`; `timestamp_aktivitas DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` |

Relasi DDL: `role_permissions.id_role → roles`; `users.id_role → roles`, `users.id_unit → units`; `moduls.id_unit_pic → units`; `indikators.id_modul → moduls`; `jadwal_moduls` ke `periodes` dan `moduls`; `evidens` ke `jadwal_moduls`, `indikators`, `users`; `reviews` ke `evidens` dan `users`; `rekomendasi_approvals` ke jadwal, modul, Ketua, dan Pimpinan; `audit_logs.id_user → users`. DDL memberi cascade pada `role_permissions → roles`, `indikators → moduls`, dan `reviews → evidens`; aturan cascade Prisma perlu diselaraskan setelah keputusan retensi/soft-delete.

### Konflik identitas dan status

- DDL legacy menggunakan ID role `adm`, `pic`, `ang`, `ket`, `pim`, `itj`. SKILLS dan seed PostgreSQL memakai ID berawalan `role-`. Perlu mapping eksplisit untuk migrasi data dan token.
- UI/handler memakai status eviden kode `n`, `u`, `o`, `r`, `a`, `p`, `f`; review antara lain `sesuai` dan `tidak_sesuai`; modul `draf`/`terbit`; rekomendasi `Menunggu`, `Disetujui`, `Ditolak`, `Revisi`/`Disposisi` di beberapa cabang. SKILLS merumuskan status bisnis yang lebih ringkas/berbeda. Jangan mengubah data/status sampai tabel mapping dan transisi disetujui.
- Modul legacy menyediakan 5 tipe input pada UI, tetapi beberapa handler konfigurasi indikator memaksa `file`; backend target harus memutuskan paritas ke perilaku nyata handler atau fitur yang tampak pada UI.
- `monev_ski.sql` adalah dump struktur **dan data**, termasuk INSERT. Tidak aman dipakai sebagai skrip migrasi langsung (berisi `DROP TABLE`, perintah MySQL, serta data). `schema.sql` lebih lama dan memiliki perbedaan panjang kolom/status/constraint. DDL target harus dibandingkan dengan schema-only PostgreSQL fisik sebelum migrasi.

### Konversi dialek yang teridentifikasi

- `ON DUPLICATE KEY UPDATE` → Prisma `upsert` atau PostgreSQL `ON CONFLICT`.
- `IFNULL` → `COALESCE`; `DATE_SUB(NOW(), INTERVAL ...)` → interval PostgreSQL/Prisma; `NOW()` → timestamp server/database.
- `tinyint(1)` → Boolean; MySQL enum perlu validasi eksplisit/Prisma enum yang kompatibel dengan nilai legacy.
- `DATETIME` legacy tidak menyimpan zona waktu; migrasi harus menetapkan interpretasi WIB untuk data waktu sebelum disimpan sebagai `timestamptz`.
- `LIKE` MySQL case-insensitive perlu dipetakan ke `mode: 'insensitive'` pada Prisma `contains`.
- Beberapa query/field export tidak sesuai DDL; jangan menyalin SQL tersebut sebelum diperbaiki dan diuji terhadap schema target.

## 7. Pemetaan role dan izin

`role_permissions` memakai menu keys `dash`, `mod`, `upl`, `jdw`, `mon`, `rep`, `rev`, `apm`, `exp`, `aud`, `usr`, `hak`, dengan flag `can_view`, `can_create`, `can_edit`, `can_delete`, `can_download`, `can_approve` (kode UI legacy `l/t/u/h/d/s`).

Matriks yang tersimpan di dump menyediakan hak per role; `auth.php` kemudian memberi pengecualian bahwa `adm` selalu lolos `hasPermission`, sedangkan `init_data` menampilkan semua kemampuan kepada Admin. Perilaku legacy untuk Admin dengan demikian berbeda dari sebagian baris matriks yang tersimpan. Peran lain mencakup akses PIC ke upload, Anggota ke modul/review, Ketua ke jadwal/monitoring/review/ekspor, Pimpinan ke approval/ekspor, dan Itjen ke repositori/audit. Penguncian peran harus diletakkan di API, tidak hanya menyembunyikan navigasi.

**Keputusan pengguna:** `role-adm` menjadi Super Admin penuh, termasuk akses eviden dan approval. Bagian RBAC pada `agents.md` root sudah diselaraskan; log audit tetap immutable. Legacy `hasPermission()` juga memberi Admin bypass seluruh izin.

## 8. Fitur legacy yang tampak tetapi tidak aktif/bermasalah

1. Login Google hanya menampilkan toast pengembangan.
2. Penyimpanan hasil edit DOCX/XLSX dinonaktifkan oleh handler 403 pertama; handler implementasi lama yang kedua tidak pernah dicapai.
3. Tipe input structured terlihat di preview dan UI, tetapi penyimpanan konfigurasi indikator memaksa tipe `file`.
4. Dashboard frontend Next saat ini memakai angka placeholder dan menampilkan approval, bukan implementasi dashboard real-time sesuai RF-25.
5. `export_modul_csv`/report merujuk kolom yang tidak ditemukan di DDL core; `bulk_approve_pic_to_pimpinan` mengambil `id_jadwal` dari tabel `moduls` yang tidak memiliki kolom tersebut.
6. Legacy menghapus file versi eviden terdahulu ketika upload revisi dan editor mengganti berkas. Ini bertentangan dengan aturan target versioning non-destruktif; perilaku target harus mengikuti aturan retensi versi baru, bukan menyalin penghapusan legacy.
7. `download_eviden` hanya memastikan login sebelum mengambil record, belum memvalidasi role/unit atas eviden tersebut. Pengunduhan target wajib memeriksa izin dan ownership.
8. Kode auto-lock legacy memeriksa deadline dengan waktu server/database tanpa penetapan eksplisit WIB; target harus melakukan evaluasi yang konsisten pada zona `Asia/Jakarta`.
9. Handler tertentu memakai `try/catch` kosong ketika menyinkronkan tabel duplikat, sehingga kegagalan sinkronisasi tidak dilaporkan.

## 9. Urutan sprint yang diusulkan

Setiap sprint menunggu persetujuan Tahap 1 dan mengakhiri perubahan dengan lint/type-check/build/test relevan tanpa menyalakan server atau mengubah database nyata.

| Sprint | Lingkup | Kriteria selesai |
|---|---|---|
| 0. Keputusan & fondasi | Putuskan konflik Admin/RBAC, nama ID role, schema canonical, status, retensi berkas, dan endpoint base URL. Selaraskan lokasi Prisma schema/migrations/seed. | Tidak ada ambiguitas skema/izin yang memblokir; migration plan dan kontrak awal disetujui. |
| 1. App shell & akses | AppShell, sidebar/topbar legacy, nav dinamis, session/auth guard, permission guard di backend, layout responsive. | Menu cocok legacy; halaman terlindungi; route dan endpoint menolak role tanpa izin. |
| 2. Data master | Units, roles, permissions read, periods, modules, indicators, schedules. | CRUD, publish draft, jadwal/tenggat, validasi input, audit dan transaksi sesuai aturan. |
| 3. Eviden | Tampilan folder/list, indikator, upload file/link/structured value sesuai keputusan, preview, riwayat versi, download/repository. | Batas 50 MB dan MIME/magic-byte; lock server-side WIB; versi lama/file lama dipertahankan. |
| 4. Review | Antrean/filter review, catatan temuan, status sesuai/perlu tindak lanjut, revisi PIC. | Transisi status tervalidasi dan perubahan eviden/review transaksional. |
| 5. Approval | Approval tunggal/massal Ketua, rekomendasi, mark-as-seen, keputusan/disposisi Pimpinan. | Status dan timestamp benar; dashboard tidak membocorkan status approval; audit lengkap. |
| 6. Dashboard & laporan | Dashboard berdasarkan role, monitoring, repositori Itjen, CSV/PDF/ZIP sesuai keputusan. | Tidak ada metrik progres ke Itjen; data ekspor cocok schema; akses unduh terotorisasi. |
| 7. Administrasi | Users/unit, matriks izin, audit read-only, notifikasi hanya jika termasuk skema/kontrak yang disetujui. | CRUD/permission audited; audit immutable; role boundaries teruji. |

## 10. Kontrak API ringkas yang disarankan

Semua endpoint bisnis memerlukan DTO tervalidasi, autentikasi JWT, pemeriksaan permission di backend, dan response/error konsisten.

```text
POST   /auth/login
GET    /auth/profile
PUT    /auth/profile
GET    /dashboard
GET/POST/PATCH/DELETE /modules
GET/POST/PATCH/DELETE /modules/:id/indicators
POST/DELETE           /modules/:id/templates
GET/POST/PATCH/DELETE /periods, /units, /schedules
GET/POST/PATCH/DELETE /evidence
GET    /evidence/:id/download
GET    /repository/modules/:id/evidence
POST   /reviews, /reviews/bulk
POST   /approvals/chair, /approvals/chair/bulk
POST   /approvals/recommendations
PATCH  /approvals/recommendations/:id/seen
POST   /approvals/leader/decision, /approvals/leader/bulk
GET    /reports/modules/:id/itjen, /reports/modules/:id.csv
GET    /reports/modules/:id/evidence.zip
GET/POST/PATCH/DELETE /users
GET/PATCH              /permissions
GET                    /audit-logs
```

Audit log untuk mutasi/unduhan/peninjauan harus dibuat internal di service/interceptor setelah otorisasi. Tidak ada endpoint `PUT`/`DELETE` audit. Route ini adalah rancangan untuk diskusi dan tidak dibuat pada Tahap 1.

## 11. Keputusan yang diperlukan sebelum Tahap 2

1. Keputusan Admin: `role-adm` adalah Super Admin penuh; `agents.md` root sudah diperbarui dan `audit_logs` tetap immutable.
2. Keputusan tabel: hanya 12 tabel inti; empat tabel paralel dikecualikan dari target.
3. Keputusan schema: DDL legacy menjadi baseline dan `backend/src/prisma/schema.prisma` adalah terjemahan PostgreSQL yang perlu diverifikasi/diperbaiki agar cocok. Audit menemukan perbedaan tipe, nullability, dan pemetaan yang tercatat pada bagian 6.
4. Keputusan role ID: gunakan ID berawalan `role-` untuk target; mapping dari ID legacy harus digunakan bila data lama dipindahkan.
5. Keputusan scope: upayakan semua fitur yang terlihat; fitur eksternal atau terblokir harus diberi status jelas, bukan dibuat tampak aktif tanpa implementasi.
6. Keputusan retensi: soft delete untuk eviden; file dan versi lama dipertahankan.
7. Untuk data MySQL, perlu disediakan file schema-only dan proses migrasi data terpisah setelah DDL PostgreSQL disetujui. Jangan menjalankan `monev_ski.sql` karena dump berisi data dan perintah DROP/MySQL.

**Gerbang tahap:** audit dan keputusan scope/retensi telah disetujui. Implementasi tahap awal berjalan tanpa mengubah schema fisik/database. Seed enam role, matriks izin, unit, serta akun uji telah diselaraskan tetapi tidak dijalankan. Migrasi data PostgreSQL tetap memerlukan persetujuan terpisah dan file schema-only.

### Hasil fondasi Tahap 2

- Ditambahkan pemetaan izin role dari tabel `role_permissions`, dengan seluruh izin untuk `role-adm` sesuai keputusan; role lain hanya menerima flag yang tersimpan dan nilai kosong dianggap tidak diizinkan.
- Seed kini membuat enam role dengan ID `role-*`, mengisi matriks izin untuk semua menu, memberi ID eksplisit pada akun uji, dan menunjuk path seed yang benar. Seeder tidak dijalankan.
- `GET /auth/profile` dan hasil login menyertakan map izin. App shell memuat profil/izin melalui endpoint ini, serta hanya menampilkan rute yang sudah tersedia.
- Dashboard placeholder yang menampilkan metrik/approval statis diganti keadaan kosong tanpa metrik progres atau status approval.
- Shortcut Administrator disamakan dengan username dari seed.
- Tipe `any` pada request auth dan payload JWT diganti tipe eksplisit.
- Validasi: `backend` build berhasil; tes `permissions.spec.ts` lulus (2 tes); lint file auth terkait berhasil; `frontend` build dan lint file yang diubah berhasil. Tidak ada server atau database yang dijalankan.
- Validasi schema awal: `prisma validate --schema src/prisma/schema.prisma` berhasil. Client Prisma kemudian berhasil dibuat ulang memakai engine binary setelah engine library default terkunci di Windows; tidak ada koneksi atau perubahan database.

### Hasil lanjutan Sprint 1 dan Sprint 2

- Sprint 1 selesai: global `ValidationPipe` (`whitelist`, `transform`, dan penolakan properti tak dikenal), JWT guard dengan pengecualian route publik, permission guard yang memeriksa `role_permissions` di database untuk role non-Admin, serta audit interceptor untuk mutasi terautentikasi.
- Sprint 1 frontend selesai: shell/menu lengkap sesuai grup legacy; menu yang belum didukung tampil nonaktif dengan penanda jelas. Aset logo dan design tokens/classes legacy ditambahkan.
- Sprint 2 selesai pada data master: CRUD unit/periode/modul/indikator/jadwal; upload template; syarat jadwal sebelum modul diterbitkan; kontrol kunci; dan jadwal disimpan/ditafsirkan sebagai waktu Asia/Jakarta (WIB).
- Endpoint aktual yang tersedia: `GET/POST/PATCH/DELETE /units`, `/periods`, `/modules`, `/indicators`, `/schedules`; `GET /modules/reference/units`, `GET /modules/available`, `POST /modules/:id/template`, `GET /schedules/reference/modules`, dan `PATCH /schedules/:id/lock`. Seluruh route bisnis dilindungi JWT dan izin RBAC.
- UI Next.js ditambahkan untuk `/units`, `/periods`, `/modules` (termasuk indikator/template), serta `/schedules`.
- Hapus unit/periode/modul/indikator/jadwal diblokir bila masih memiliki relasi historis yang relevan; file template lama tidak dihapus dari penyimpanan.
- Belum ada route upload eviden; karena itu penguncian unggah PIC berdasarkan tenggat dan versioning eviden non-destruktif tetap menjadi pekerjaan Sprint 3, bukan diklaim selesai pada Sprint 2.
- Tidak diperlukan `prisma db push`/`migrate` untuk build, lint, atau unit test. Pengujian integrasi yang memerlukan tabel PostgreSQL mengikuti schema target tetap menunggu persetujuan terpisah sebelum perubahan fisik database.
- Validasi akhir: build dan lint backend/frontend berhasil; seluruh 5 unit test backend lulus. Tidak ada server yang dinyalakan dan tidak ada koneksi, migrasi, atau seeding database.
