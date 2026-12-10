import type { ScheduleStageItem } from './master-data';

export interface ReviewModuleSummary {
  id_modul: string;
  nama_modul: string;
  id_unit_pic: string;
  nama_unit: string;
  total_indikator: number;
  tenggat_unggah: string | null;
  is_locked: boolean;
  nama_periode: string | null;
  jumlah_review?: number;
  review_ke?: number;
  target_tahap?: number;
  tahap_aktif?: number;
  jadwal_tahapan?: ScheduleStageItem[] | null;
}

export interface ReviewQueueItem {
  id_eviden: string;
  id_jadwal: string;
  id_indikator: string;
  id_user_pic: string;
  nama_pic: string;
  id_modul: string;
  nama_modul: string;
  id_unit: string;
  nama_unit: string;
  deskripsi_indikator: string;
  nomor_urut: number;
  input_type: string | null;
  nama_file: string;
  path_file: string;
  ukuran_file_mb: number;
  format_file: string;
  versi: number;
  status_eviden: string;
  waktu_unggah: string;
  nilai_isian: string | null;
  catatan_temuan: string | null;
  status_kesesuaian: string | null;
  nama_reviewer: string | null;
  waktu_review: string | null;
  review_count?: number;
  review_ke?: number;
  target_review?: number;
  review_history?: Array<{
    review_ke: number;
    status_kesesuaian: string;
    catatan_temuan: string | null;
    waktu_review: string | null;
    nama_reviewer: string;
  }>;
}

export interface ReviewQueueResponse {
  moduls: ReviewModuleSummary[];
  units: Array<{ id_unit: string; nama_unit: string }>;
  items: ReviewQueueItem[];
}
