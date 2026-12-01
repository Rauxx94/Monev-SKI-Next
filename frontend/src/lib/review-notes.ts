export interface ClassifiedReviewNote {
  source: 'pimpinan' | 'ski';
  label: 'Catatan Pimpinan' | 'Catatan SKI';
  text: string;
}

const PIMPINAN_PREFIXES = [
  'Instruksi Revisi Pimpinan (Kembali ke PIC):',
  'Penolakan Pimpinan (Kembali ke SKI):',
];

export function classifyReviewNote(
  catatan: string | null | undefined,
): ClassifiedReviewNote | null {
  const raw = catatan?.trim();
  if (!raw || raw === '-') return null;
  for (const prefix of PIMPINAN_PREFIXES) {
    if (raw.startsWith(prefix)) {
      return {
        source: 'pimpinan',
        label: 'Catatan Pimpinan',
        text: raw.slice(prefix.length).trim() || raw,
      };
    }
  }
  return {
    source: 'ski',
    label: 'Catatan SKI',
    text: raw,
  };
}
