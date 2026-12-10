import { useState } from 'react';
import LargeDatePicker, { type OccupiedDateRange } from '@/components/schedules/LargeDatePicker';
import type { PeriodRecord, ScheduleStageItem } from '@/types/master-data';

export interface ScheduleValues {
  id_periode: string;
  tenggat_unggah: string;
  mulai_penilaian: string;
  target_tahap?: number;
  tahap_aktif?: number;
  jadwal_tahapan?: ScheduleStageItem[];
}

export const EMPTY_SCHEDULE: ScheduleValues = {
  id_periode: '',
  tenggat_unggah: '',
  mulai_penilaian: '',
  target_tahap: 1,
  tahap_aktif: 1,
  jadwal_tahapan: [{ tahap: 1, mulai_penilaian: '', tenggat_unggah: '' }],
};

function buildStagesList(
  count: number,
  current: ScheduleStageItem[] | undefined,
  fallbackMulai: string,
  fallbackTenggat: string,
): ScheduleStageItem[] {
  const byTahap = new Map((current ?? []).map((s) => [s.tahap, s]));
  const next: ScheduleStageItem[] = [];
  for (let t = 1; t <= count; t++) {
    const existing = byTahap.get(t);
    next.push({
      tahap: t,
      mulai_penilaian: existing?.mulai_penilaian ?? (t === 1 ? fallbackMulai : ''),
      tenggat_unggah: existing?.tenggat_unggah ?? (t === 1 ? fallbackTenggat : ''),
    });
  }
  return next;
}

export default function ScheduleFields({
  form,
  periods,
  onChange,
  occupiedRanges = [],
  usedPeriodIds = [],
}: {
  form: ScheduleValues;
  periods: PeriodRecord[];
  onChange: (values: ScheduleValues) => void;
  occupiedRanges?: OccupiedDateRange[];
  usedPeriodIds?: string[];
}) {
  const targetTahap = Math.max(1, form.target_tahap ?? 1);
  const [tahapInput, setTahapInput] = useState(String(targetTahap));
  const stages = buildStagesList(
    targetTahap,
    form.jadwal_tahapan,
    form.mulai_penilaian,
    form.tenggat_unggah,
  );

  const updateStage = (
    tahapNum: number,
    patch: Partial<Pick<ScheduleStageItem, 'mulai_penilaian' | 'tenggat_unggah'>>,
  ) => {
    const nextStages = stages.map((s) =>
      s.tahap === tahapNum ? { ...s, ...patch } : s,
    );
    const activeIdx = Math.min(targetTahap, Math.max(1, form.tahap_aktif ?? 1)) - 1;
    const activeStage = nextStages[activeIdx] ?? nextStages[0];
    onChange({
      ...form,
      target_tahap: targetTahap,
      jadwal_tahapan: nextStages,
      mulai_penilaian: activeStage?.mulai_penilaian ?? form.mulai_penilaian,
      tenggat_unggah: activeStage?.tenggat_unggah ?? form.tenggat_unggah,
    });
  };

  return (
    <>
      <div className="field">
        <label htmlFor="schedule-period">Periode</label>
        <select
          id="schedule-period"
          required
          value={form.id_periode}
          onChange={(event) => {
            const nextPeriodId = event.target.value;
            const selectedPeriod = periods.find((p) => p.id_periode === nextPeriodId);
            const periodTarget = Math.max(1, selectedPeriod?.jumlah_review ?? 1);
            const nextStages = buildStagesList(
              periodTarget,
              form.jadwal_tahapan,
              form.mulai_penilaian,
              form.tenggat_unggah,
            );
            setTahapInput(String(periodTarget));
            onChange({
              ...form,
              id_periode: nextPeriodId,
              target_tahap: periodTarget,
              tahap_aktif: Math.min(periodTarget, Math.max(1, form.tahap_aktif ?? 1)),
              jadwal_tahapan: nextStages,
            });
          }}
        >
          <option value="">Pilih periode</option>
          {periods.map((period) => {
            const isUsed = usedPeriodIds.includes(period.id_periode);
            return (
              <option key={period.id_periode} value={period.id_periode}>
                {period.nama_periode} · {period.siklus} {period.tahun}
                {isUsed ? ' (Sudah Terjadwal)' : ''}
              </option>
            );
          })}
        </select>
      </div>
      <div className="field">
        <label htmlFor="schedule-target-tahap">Jumlah Tahap Penilaian</label>
        <input
          id="schedule-target-tahap"
          type="number"
          min={1}
          max={24}
          value={tahapInput}
          onChange={(event) => {
            setTahapInput(event.target.value);
            const parsed = Number(event.target.value);
            if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 24) {
              const nextStages = buildStagesList(
                parsed,
                form.jadwal_tahapan,
                form.mulai_penilaian,
                form.tenggat_unggah,
              );
              const nextAktif = Math.min(parsed, Math.max(1, form.tahap_aktif ?? 1));
              const activeStage = nextStages[nextAktif - 1] ?? nextStages[0];
              onChange({
                ...form,
                target_tahap: parsed,
                tahap_aktif: nextAktif,
                jadwal_tahapan: nextStages,
                mulai_penilaian: activeStage?.mulai_penilaian ?? form.mulai_penilaian,
                tenggat_unggah: activeStage?.tenggat_unggah ?? form.tenggat_unggah,
              });
            }
          }}
          onBlur={() => {
            const clamped = Math.min(24, Math.max(1, Number(tahapInput) || 1));
            setTahapInput(String(clamped));
            const nextStages = buildStagesList(
              clamped,
              form.jadwal_tahapan,
              form.mulai_penilaian,
              form.tenggat_unggah,
            );
            onChange({
              ...form,
              target_tahap: clamped,
              tahap_aktif: Math.min(clamped, Math.max(1, form.tahap_aktif ?? 1)),
              jadwal_tahapan: nextStages,
            });
          }}
        />
      </div>

      {targetTahap === 1 ? (
        <>
          <div className="field">
            <label htmlFor="schedule-deadline">Tanggal Tenggat Unggah</label>
            <LargeDatePicker
              id="schedule-deadline"
              value={form.tenggat_unggah}
              onChange={(next) => updateStage(1, { tenggat_unggah: next })}
              placeholder="Pilih tanggal"
              occupiedRanges={occupiedRanges}
            />
          </div>
          <div className="field">
            <label htmlFor="schedule-assessment">Tanggal Mulai Penilaian</label>
            <LargeDatePicker
              id="schedule-assessment"
              value={form.mulai_penilaian}
              onChange={(next) => updateStage(1, { mulai_penilaian: next })}
              placeholder="Pilih tanggal"
              occupiedRanges={occupiedRanges}
            />
          </div>
        </>
      ) : (
        <div
          style={{
            gridColumn: '1 / -1',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
            Jadwal Penilaian per Tahap ({targetTahap} Tahap)
          </div>
          {stages.map((st) => (
            <div
              key={st.tahap}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(110px, auto) 1fr 1fr',
                gap: 10,
                alignItems: 'end',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '10px 12px',
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#075e57', paddingBottom: 8 }}>
                Tahap {st.tahap}
                {st.tahap === targetTahap ? ' (Final)' : ''}
              </div>
              <div className="field">
                <label htmlFor={`stage-mulai-${st.tahap}`}>Mulai Penilaian</label>
                <LargeDatePicker
                  id={`stage-mulai-${st.tahap}`}
                  value={st.mulai_penilaian}
                  onChange={(next) => updateStage(st.tahap, { mulai_penilaian: next })}
                  placeholder="Pilih tanggal"
                  occupiedRanges={occupiedRanges}
                />
              </div>
              <div className="field">
                <label htmlFor={`stage-tenggat-${st.tahap}`}>Tenggat Unggah</label>
                <LargeDatePicker
                  id={`stage-tenggat-${st.tahap}`}
                  value={st.tenggat_unggah}
                  onChange={(next) => updateStage(st.tahap, { tenggat_unggah: next })}
                  placeholder="Pilih tanggal"
                  occupiedRanges={occupiedRanges}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
