import type { ScheduleStageItem } from './master-data';

export interface ApprovalQueueItem {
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
  tahap_aktif?: number;
  target_tahap?: number;
  jadwal_tahapan?: ScheduleStageItem[] | null;
}

export interface RecommendationItem {
  id_rekomendasi: string;
  id_jadwal: string;
  id_modul: string;
  nama_modul: string;
  nama_ketua: string;
  nama_pimpinan: string | null;
  poin_rekomendasi: string;
  status_approval_ketua: string;
  is_dilihat_pimpinan: boolean;
  waktu_dilihat_pimpinan: string | null;
  keputusan_pimpinan: string;
  catatan_disposisi: string | null;
  waktu_keputusan: string | null;
}

export interface LeaderQueueResponse {
  items: ApprovalQueueItem[];
  recommendations: RecommendationItem[];
}
