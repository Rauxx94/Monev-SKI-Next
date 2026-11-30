import LargeDatePicker from '@/components/schedules/LargeDatePicker';
import type { PeriodRecord } from '@/types/master-data';

export interface ScheduleValues {
  id_periode: string;
  tenggat_unggah: string;
  mulai_penilaian: string;
}

export const EMPTY_SCHEDULE: ScheduleValues = {
  id_periode: '',
  tenggat_unggah: '',
  mulai_penilaian: '',
};

export default function ScheduleFields({ form, periods, onChange }: {
  form: ScheduleValues;
  periods: PeriodRecord[];
  onChange: (values: ScheduleValues) => void;
}) {
  return (
    <>
      <div className="field">
        <label htmlFor="schedule-period">Periode</label>
        <select
          id="schedule-period"
          required
          value={form.id_periode}
          onChange={(event) => onChange({ ...form, id_periode: event.target.value })}
        >
          <option value="">Pilih periode</option>
          {periods.map((period) => (
            <option key={period.id_periode} value={period.id_periode}>
              {period.nama_periode} · {period.siklus} {period.tahun}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="schedule-deadline">Tanggal Tenggat Unggah</label>
        <LargeDatePicker
          id="schedule-deadline"
          value={form.tenggat_unggah}
          onChange={(next) =>
            onChange({ ...form, tenggat_unggah: next })
          }
          placeholder="Pilih tanggal "
        />
      </div>
      <div className="field">
        <label htmlFor="schedule-assessment">Tanggal Mulai Penilaian</label>
        <LargeDatePicker
          id="schedule-assessment"
          value={form.mulai_penilaian}
          onChange={(next) =>
            onChange({ ...form, mulai_penilaian: next })
          }
          placeholder="Pilih tanggal "
        />
      </div>
    </>
  );
}
