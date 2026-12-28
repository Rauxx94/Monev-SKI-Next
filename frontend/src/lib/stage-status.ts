import type { ScheduleStageItem } from '@/types/master-data';

export interface StageStatusBadgeMeta {
  label: string;
  detail: string | null;
  bg: string;
  color: string;
  border: string;
}

export function formatShortWibDate(
  value: string | null | undefined,
  lang: 'id' | 'en' = 'id',
): string | null {
  if (!value) return null;
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00+07:00`
      : value;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', {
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
  lang?: 'id' | 'en';
}): StageStatusBadgeMeta {
  const status = params.statusEviden ?? 'n';
  const tahapAktif = params.tahapAktif ?? 1;
  const targetTahap = params.targetTahap ?? 1;
  const stages = Array.isArray(params.jadwalTahapan) ? params.jadwalTahapan : [];
  const en = params.lang === 'en';

  if (status === 'n') {
    return {
      label: en ? 'Not Uploaded' : 'Belum Diunggah',
      detail: null,
      bg: '#fef3c7',
      color: '#92400e',
      border: '#fde68a',
    };
  }

  if (status === 'r') {
    return {
      label: en ? 'Needs Follow-Up (Revision)' : 'Perlu Tindak Lanjut (Revisi)',
      detail: null,
      bg: '#ffe4e6',
      color: '#9f1239',
      border: '#fecdd3',
    };
  }

  if (status === 'f' || status === 's') {
    return {
      label:
        status === 'f'
          ? en
            ? 'Final Completed'
            : 'Selesai Final'
          : en
            ? 'Compliant (Approved)'
            : 'Sesuai (Disetujui)',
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
      const currEnd = formatShortWibDate(currStage?.tenggat_unggah, params.lang);
      const nextStart = formatShortWibDate(nextStage?.mulai_penilaian, params.lang);
      const detailParts: string[] = [];
      if (currEnd)
        detailParts.push(
          en ? `Stage ${tahapAktif} ended ${currEnd}` : `Tahap ${tahapAktif} selesai ${currEnd}`,
        );
      if (nextStart)
        detailParts.push(
          en
            ? `Stage ${tahapAktif + 1} starts ${nextStart}`
            : `Tahap ${tahapAktif + 1} mulai ${nextStart}`,
        );

      return {
        label: en
          ? `Stage ${tahapAktif}/${targetTahap} Done — Next Stage ${tahapAktif + 1}`
          : `Selesai Tahap ${tahapAktif}/${targetTahap} — Lanjut Tahap ${tahapAktif + 1}`,
        detail: detailParts.length > 0 ? detailParts.join(' • ') : null,
        bg: '#fef3c7',
        color: '#92400e',
        border: '#fde68a',
      };
    }

    return {
      label:
        targetTahap > 1
          ? en
            ? `Stage ${tahapAktif}/${targetTahap} Approved by Leader`
            : `Tahap ${tahapAktif}/${targetTahap} Disetujui Pimpinan`
          : en
            ? 'Approved by Leader'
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
      formatShortWibDate(prevStage?.tenggat_unggah, params.lang) ??
      formatShortWibDate(params.waktuReview, params.lang);
    const nextStartDate =
      formatShortWibDate(currStage?.mulai_penilaian, params.lang) ??
      formatShortWibDate(params.mulaiPenilaian, params.lang);

    if (targetTahap > 1 && tahapAktif > 1) {
      const detailParts: string[] = [];
      if (prevDoneDate)
        detailParts.push(
          en ? `Stage ${prevNum} ended ${prevDoneDate}` : `Tahap ${prevNum} selesai ${prevDoneDate}`,
        );
      if (nextStartDate)
        detailParts.push(
          en ? `Stage ${tahapAktif} starts: ${nextStartDate}` : `Mulai Tahap ${tahapAktif}: ${nextStartDate}`,
        );

      return {
        label: en
          ? `Stage ${prevNum} Done — Submit Stage ${tahapAktif}/${targetTahap}`
          : `Selesai Tahap ${prevNum} — Kirim Eviden Tahap ${tahapAktif}/${targetTahap}`,
        detail: detailParts.length > 0 ? detailParts.join(' • ') : null,
        bg: '#fef3c7',
        color: '#92400e',
        border: '#fde68a',
      };
    }

    return {
      label: en ? 'Pending (Next Review)' : 'Tertunda (Reviu Berikutnya)',
      detail: nextStartDate ? (en ? `Starts ${nextStartDate}` : `Mulai ${nextStartDate}`) : null,
      bg: '#fef3c7',
      color: '#92400e',
      border: '#fde68a',
    };
  }

  if (status === 'a') {
    return {
      label:
        targetTahap > 1
          ? en
            ? `Awaiting Leader (Stage ${tahapAktif}/${targetTahap})`
            : `Menunggu Pimpinan (Tahap ${tahapAktif}/${targetTahap})`
          : en
            ? 'Awaiting Leader'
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
          ? en
            ? `Awaiting SKI Chair (Stage ${tahapAktif}/${targetTahap})`
            : `Menunggu Ketua SKI (Tahap ${tahapAktif}/${targetTahap})`
          : en
            ? 'Awaiting SKI Chair'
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
        ? en
          ? `Awaiting SKI Review (Stage ${tahapAktif}/${targetTahap})`
          : `Menunggu Reviu SKI (Tahap ${tahapAktif}/${targetTahap})`
        : en
          ? 'Awaiting SKI Review'
          : 'Menunggu Reviu SKI',
    detail: null,
    bg: '#dbeafe',
    color: '#1e40af',
    border: '#bfdbfe',
  };
}
