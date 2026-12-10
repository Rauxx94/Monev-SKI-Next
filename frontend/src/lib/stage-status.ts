import type { ScheduleStageItem } from '@/types/master-data';

export interface StageStatusBadgeMeta {
  label: string;
  detail: string | null;
  bg: string;
  color: string;
  border: string;
}

export function formatShortWibDate(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00+07:00`
      : value;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(d);
  } catch {
    return null;
  }
}

export function getStageStatusMeta(params: {
  statusEviden?: string | null;
  tahapAktif?: number;
  targetTahap?: number;
  jadwalTahapan?: ScheduleStageItem[] | null;
  mulaiPenilaian?: string | null;
  waktuReview?: string | null;
}): StageStatusBadgeMeta {
  const status = params.statusEviden ?? 'n';
  const tahapAktif = params.tahapAktif ?? 1;
  const targetTahap = params.targetTahap ?? 1;
  const stages = Array.isArray(params.jadwalTahapan) ? params.jadwalTahapan : [];

  if (status === 'n') {
    return {
      label: 'Belum Diunggah',
      detail: null,
      bg: '#fef3c7',
      color: '#92400e',
      border: '#fde68a',
    };
  }

  if (status === 'r') {
    return {
      label: 'Perlu Tindak Lanjut (Revisi)',
      detail: null,
      bg: '#ffe4e6',
      color: '#9f1239',
      border: '#fecdd3',
    };
  }

  if (status === 'f' || status === 's') {
    return {
      label: status === 'f' ? 'Selesai Final' : 'Sesuai (Disetujui)',
      detail: null,
      bg: '#dcfce7',
      color: '#166534',
      border: '#bbf7d0',
    };
  }

  if (status === 'p') {
    if (tahapAktif < targetTahap) {
      const currStage = stages.find((s) => s.tahap === tahapAktif);
      const nextStage = stages.find((s) => s.tahap === tahapAktif + 1);
      const currEnd = formatShortWibDate(currStage?.tenggat_unggah);
      const nextStart = formatShortWibDate(nextStage?.mulai_penilaian);
      const detailParts: string[] = [];
      if (currEnd) detailParts.push(`Tahap ${tahapAktif} selesai ${currEnd}`);
      if (nextStart) detailParts.push(`Tahap ${tahapAktif + 1} mulai ${nextStart}`);

      return {
        label: `Selesai Tahap ${tahapAktif}/${targetTahap} — Lanjut Tahap ${tahapAktif + 1}`,
        detail: detailParts.length > 0 ? detailParts.join(' • ') : null,
        bg: '#fef3c7',
        color: '#92400e',
        border: '#fde68a',
      };
    }

    return {
      label:
        targetTahap > 1
          ? `Tahap ${tahapAktif}/${targetTahap} Disetujui Pimpinan`
          : 'Disetujui Pimpinan',
      detail: null,
      bg: '#dcfce7',
      color: '#166534',
      border: '#bbf7d0',
    };
  }

  if (status === 't') {
    const prevNum = Math.max(1, tahapAktif - 1);
    const prevStage = stages.find((s) => s.tahap === prevNum);
    const currStage = stages.find((s) => s.tahap === tahapAktif);
    const prevDoneDate =
      formatShortWibDate(prevStage?.tenggat_unggah) ??
      formatShortWibDate(params.waktuReview);
    const nextStartDate =
      formatShortWibDate(currStage?.mulai_penilaian) ??
      formatShortWibDate(params.mulaiPenilaian);

    if (targetTahap > 1 && tahapAktif > 1) {
      const detailParts: string[] = [];
      if (prevDoneDate) detailParts.push(`Tahap ${prevNum} selesai ${prevDoneDate}`);
      if (nextStartDate) detailParts.push(`Mulai Tahap ${tahapAktif}: ${nextStartDate}`);

      return {
        label: `Selesai Tahap ${prevNum} — Kirim Eviden Tahap ${tahapAktif}/${targetTahap}`,
        detail: detailParts.length > 0 ? detailParts.join(' • ') : null,
        bg: '#fef3c7',
        color: '#92400e',
        border: '#fde68a',
      };
    }

    return {
      label: 'Pending (Review Berikutnya)',
      detail: nextStartDate ? `Mulai ${nextStartDate}` : null,
      bg: '#fef3c7',
      color: '#92400e',
      border: '#fde68a',
    };
  }

  if (status === 'a') {
    return {
      label:
        targetTahap > 1
          ? `Menunggu Pimpinan (Tahap ${tahapAktif}/${targetTahap})`
          : 'Menunggu Pimpinan',
      detail: null,
      bg: '#f3e8ff',
      color: '#7e22ce',
      border: '#e9d5ff',
    };
  }

  if (status === 'o') {
    return {
      label:
        targetTahap > 1
          ? `Menunggu Ketua SKI (Tahap ${tahapAktif}/${targetTahap})`
          : 'Menunggu Ketua SKI',
      detail: null,
      bg: '#dbeafe',
      color: '#1e40af',
      border: '#bfdbfe',
    };
  }

  return {
    label:
      targetTahap > 1
        ? `Menunggu Review SKI (Tahap ${tahapAktif}/${targetTahap})`
        : 'Menunggu Review SKI',
    detail: null,
    bg: '#dbeafe',
    color: '#1e40af',
    border: '#bfdbfe',
  };
}
