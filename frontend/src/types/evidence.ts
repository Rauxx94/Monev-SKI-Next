import type {
  IndicatorRecord,
  ScheduleStageItem,
  TemplateItem,
} from './master-data';

export interface EvidenceItem {
  id_eviden: string;
  id_jadwal: string;
  id_indikator: string;
  id_user_pic: string;
  nama_pic: string;
  nama_file: string;
  path_file: string;
  ukuran_file_mb: number;
  format_file: string;
  versi: number;
  status_eviden: string;
  waktu_unggah: string;
  nilai_isian: string | null;
  folder_label?: string | null;
  catatan_temuan: string | null;
  status_kesesuaian: string | null;
  nama_reviewer: string | null;
}

export interface EvidenceScheduleSummary {
  id_jadwal: string;
  id_periode: string;
  tenggat_unggah: string;
  mulai_penilaian: string;
  is_locked: boolean;
  is_deadline_passed?: boolean;
  is_effective_locked?: boolean;
  nama_periode: string;
  siklus: string;
  tahun: number;
  target_tahap?: number;
  tahap_aktif?: number;
  jadwal_tahapan?: ScheduleStageItem[] | null;
  filled_count?: number;
  final_count?: number;
  total_indikator?: number;
  pct?: number;
  is_completed?: boolean;
}

export interface EvidenceRecommendation {
  id_rekomendasi: string;
  status_approval_ketua: string;
  keputusan_pimpinan: string | null;
  poin_rekomendasi: string;
  catatan_disposisi: string | null;
}

export interface EvidenceCatalogModule {
  id_modul: string;
  nama_modul: string;
  jenis_template: string;
  file_referensi: string | null;
  templates?: TemplateItem[];
  status_template: string;
  id_unit_pic: string;
  nama_unit: string;
  module_type: string | null;
  active_schedule: EvidenceScheduleSummary | null;
  schedules: EvidenceScheduleSummary[];
  indikators: IndicatorRecord[];
  evidens: EvidenceItem[];
  rekomendasi: EvidenceRecommendation | null;
}

export interface EvidenceActivityLog {
  id_log: string;
  nama_lengkap: string;
  role_saat_aksi: string;
  jenis_aksi: string;
  objek_target: string;
  timestamp_aktivitas: string;
}

export interface EvidenceModuleDetail {
  modul: {
    id_modul: string;
    nama_modul: string;
    jenis_template: string;
    file_referensi: string | null;
    templates?: TemplateItem[];
    status_template: string;
    id_unit_pic: string;
    nama_unit: string;
    module_type: string | null;
  };
  schedule: EvidenceScheduleSummary;
  schedules?: EvidenceScheduleSummary[];
  indikators: IndicatorRecord[];
  evidens: EvidenceItem[];
  versions_by_indicator: Record<string, EvidenceItem[]>;
  rekomendasi: EvidenceRecommendation | null;
  activity_logs: EvidenceActivityLog[];
}

export interface EvidenceVersionItem {
  id_eviden: string;
  id_jadwal: string;
  id_indikator: string;
  nama_pic: string;
  nama_file: string;
  path_file: string;
  ukuran_file_mb: number;
  format_file: string;
  versi: number;
  status_eviden: string;
  waktu_unggah: string;
  nilai_isian: string | null;
  folder_label?: string | null;
  catatan_temuan: string | null;
  nama_reviewer: string | null;
}
