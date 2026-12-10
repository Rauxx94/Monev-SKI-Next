export interface UnitRecord {
  id_unit: string;
  nama_unit: string;
}

export interface PeriodRecord {
  id_periode: string;
  nama_periode: string;
  siklus: 'Bulanan' | 'Triwulan' | 'Semester' | 'Tahunan';
  tahun: number;
  jumlah_review?: number;
  review_ke?: number;
}

export interface IndicatorRecord {
  id_indikator: string;
  id_modul: string;
  deskripsi_indikator: string;
  nomor_urut: number;
  input_type: string | null;
  guide_notes: string | null;
  is_mandatory: boolean | null;
}

export interface TemplateItem {
  id: string;
  nama: string;
  file: string;
}

export interface ModuleRecord {
  id_modul: string;
  nama_modul: string;
  jenis_template: string;
  file_referensi: string | null;
  templates?: TemplateItem[];
  status_template: 'draf' | 'terbit';
  id_unit_pic: string;
  module_type: string | null;
  scoring_threshold: string | number | null;
  units?: { nama_unit: string };
  indikators?: Array<{ id_indikator: string; is_mandatory: boolean | null }>;
  jadwal_moduls?: Array<{
    id_jadwal: string;
    tenggat_unggah: string;
    mulai_penilaian: string;
    periodes: { nama_periode: string; siklus: string; tahun: number };
  }>;
  _count?: { indikators: number; jadwal_moduls: number };
}

export interface ScheduleStageItem {
  tahap: number;
  mulai_penilaian: string;
  tenggat_unggah: string;
}

export interface ScheduleRecord {
  id_jadwal: string;
  id_periode: string;
  id_modul: string;
  tenggat_unggah: string;
  mulai_penilaian: string;
  is_locked: boolean | null;
  target_tahap?: number;
  tahap_aktif?: number;
  jadwal_tahapan?: ScheduleStageItem[] | null;
  periodes: PeriodRecord;
  moduls: Pick<
    ModuleRecord,
    'id_modul' | 'nama_modul' | 'status_template' | 'id_unit_pic'
  > & { units?: { nama_unit: string } };
}

export type ScheduleModuleOption = Pick<
  ModuleRecord,
  'id_modul' | 'nama_modul' | 'status_template' | 'id_unit_pic'
> & { units: { nama_unit: string } };
