'use client';

import { useState, type FormEvent } from 'react';
import { Eye, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { ReviewQueueItem } from '@/types/review';

interface ReviewEvalModalProps {
  item: ReviewQueueItem;
  canApproveFinal?: boolean;
  onPreview: () => void;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export default function ReviewEvalModal({
  item,
  onPreview,
  onClose,
  onSuccess,
}: ReviewEvalModalProps) {
  const [decision, setDecision] = useState<'ok' | 'revisi' | 'pending'>(
    item.status_eviden === 't'
      ? 'pending'
      : item.status_eviden === 'r'
        ? 'revisi'
        : 'ok',
  );
  const [catatan, setCatatan] = useState(item.catatan_temuan ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    if (decision === 'revisi' && !catatan.trim()) {
      setErrorMessage(
        'Catatan temuan wajib diisi apabila berkas dikembalikan ke PIC untuk revisi.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          reviews: [
            {
              id_eviden: item.id_eviden,
              status: decision,
              catatan: catatan.trim() || undefined,
            },
          ],
        }),
      });
      onSuccess(res.message);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan hasil evaluasi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
              Tinjau &amp; Nilai Eviden
            </h3>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              {item.nama_modul} • {item.nama_unit}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 10,
            padding: '10px 12px',
            marginBottom: 12,
            fontSize: 13,
          }}
        >
          <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
            {item.deskripsi_indikator}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: '#475569' }}>
              Berkas: <strong>{item.nama_file}</strong> (v{item.versi}) · Putaran ke-
              <strong>{(item.review_count ?? 0) + 1}</strong> dari{' '}
              <strong>{item.target_review ?? 1}</strong>
            </span>
            <button type="button" className="btn o sm" onClick={onPreview}>
              <Eye size={13} /> Lihat Berkas Full-Page
            </button>
          </div>
        </div>

        {(item.review_history?.length ?? 0) > 0 && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 10,
              padding: '8px 12px',
              marginBottom: 12,
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700, color: '#92400e', marginBottom: 4 }}>
              Riwayat Putaran Review ({item.review_history?.length}x)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {item.review_history?.map((h, idx) => (
                <div key={`${h.review_ke}-${idx}`} style={{ color: '#475569' }}>
                  <strong>Review {h.review_ke}</strong> ({h.status_kesesuaian}) —{' '}
                  {h.catatan_temuan || 'Tanpa catatan'}
                </div>
              ))}
            </div>
          </div>
        )}

        {errorMessage && (
          <p className="notice" role="alert" style={{ marginBottom: 12 }}>
            {errorMessage}
          </p>
        )}

        <form onSubmit={handleSubmit} className="page-stack" style={{ gap: 12 }}>
          <div className="field">
            <label>Keputusan Evaluasi SKI</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="radio"
                  name="revDecision"
                  checked={decision === 'ok'}
                  onChange={() => setDecision('ok')}
                />
                Sesuai — Ajukan ke Meja Pimpinan
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#be123c' }}>
                <input
                  type="radio"
                  name="revDecision"
                  checked={decision === 'revisi'}
                  onChange={() => setDecision('revisi')}
                />
                Belum Sesuai — Kembalikan ke PIC untuk Revisi
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#92400e' }}>
                <input
                  type="radio"
                  name="revDecision"
                  checked={decision === 'pending'}
                  onChange={() => setDecision('pending')}
                />
                Pending — Tunda ke Jadwal Review Berikutnya
              </label>
            </div>
          </div>

          <div className="field">
            <label htmlFor="rev-catatan">
              Catatan Temuan / Evaluasi {decision === 'revisi' ? '(Wajib)' : '(Opsional)'}
            </label>
            <textarea
              id="rev-catatan"
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tuliskan catatan pemeriksaan atau instruksi perbaikan untuk PIC..."
              required={decision === 'revisi'}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn o w-full sm:w-auto"
              onClick={onClose}
              disabled={submitting}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn w-full sm:w-auto"
              disabled={submitting}
            >
              {submitting ? 'Menyimpan...' : 'Simpan Hasil Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
