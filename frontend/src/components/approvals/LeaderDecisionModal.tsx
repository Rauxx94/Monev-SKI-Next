'use client';

import { useState } from 'react';
import { Eye, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { classifyReviewNote } from '@/lib/review-notes';
import type { ApprovalQueueItem } from '@/types/approval';

interface LeaderDecisionModalProps {
  item: ApprovalQueueItem;
  onPreview: () => void;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export default function LeaderDecisionModal({
  item,
  onPreview,
  onClose,
  onSuccess,
}: LeaderDecisionModalProps) {
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const isRevisi = item.versi > 1;

  const submitDecision = async (keputusan: 'Setuju' | 'Ditolak' | 'Revisi') => {
    setErrorMessage('');
    if ((keputusan === 'Ditolak' || keputusan === 'Revisi') && !catatan.trim()) {
      setErrorMessage(
        keputusan === 'Ditolak'
          ? 'Tuliskan catatan alasan penolakan untuk Tim SKI terlebih dahulu!'
          : 'Tuliskan instruksi revisi perbaikan untuk PIC terlebih dahulu!',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/approvals/leader/decision', {
        method: 'POST',
        body: JSON.stringify({
          id_eviden: item.id_eviden,
          keputusan,
          catatan_disposisi: catatan.trim() || undefined,
        }),
      });
      onSuccess(res.message);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memproses keputusan pimpinan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card" style={{ maxWidth: 640 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
            Evaluasi &amp; Keputusan Pimpinan
          </h3>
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
            background: '#ecfdf5',
            padding: '12px 16px',
            borderRadius: 12,
            marginBottom: 14,
            borderLeft: '4px solid #087066',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: '#075e57', textTransform: 'uppercase' }}>
            Modul: {item.nama_modul}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
            {item.deskripsi_indikator}
          </div>
          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
            PIC: <strong>{item.nama_pic} ({item.nama_unit})</strong>
          </div>
        </div>

        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '12px 14px',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
              Dokumen Eviden Bukti:
            </span>
            <span className="tag" style={{ fontWeight: 700 }}>
              {isRevisi ? `Versi ${item.versi} (Revisi)` : 'Versi 1'}
            </span>
          </div>
          <div style={{ margin: '8px 0' }}>
            <button
              type="button"
              className="btn o sm w-full justify-start text-left"
              onClick={onPreview}
            >
              <Eye size={15} className="shrink-0" />
              <span className="min-w-0 break-words">
                Pratinjau Dokumen ({item.nama_file})
              </span>
            </button>
          </div>
          {(() => {
            const note = classifyReviewNote(item.catatan_temuan);
            if (!note) return null;
            const isPim = note.source === 'pimpinan';
            const isPositiveSki = !isPim && item.status_kesesuaian === 'sesuai';
            return (
              <div
                style={{
                  marginTop: 8,
                  padding: '8px 12px',
                  background: isPim
                    ? '#fffbeb'
                    : isPositiveSki
                      ? '#f0fdfa'
                      : '#fff1f2',
                  borderLeft: `3px solid ${
                    isPim ? '#f59e0b' : isPositiveSki ? '#0d9488' : '#f43f5e'
                  }`,
                  borderRadius: 8,
                  fontSize: 12,
                  color: isPim
                    ? '#92400e'
                    : isPositiveSki
                      ? '#065f46'
                      : '#9f1239',
                }}
              >
                <strong>
                  {isPim ? 'Catatan Pimpinan Sebelumnya:' : 'Catatan Evaluasi Tim SKI:'}
                </strong>
                <br />
                {note.text}
              </div>
            );
          })()}
        </div>

        {errorMessage && (
          <p className="notice" role="alert" style={{ marginBottom: 12 }}>
            {errorMessage}
          </p>
        )}

        <div className="field" style={{ marginBottom: 14 }}>
          <label htmlFor="pim-disposisi">
            Catatan / Arahan Disposisi Pimpinan{' '}
            <span style={{ fontWeight: 400, color: '#64748b' }}>
              (Wajib diisi jika Ditolak atau Revisi)
            </span>
          </label>
          <textarea
            id="pim-disposisi"
            rows={3}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Tuliskan arahan persetujuan, alasan penolakan ke SKI, atau instruksi revisi ke PIC..."
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            className="btn o sm order-3 w-full sm:order-1 sm:mr-auto sm:w-auto"
            onClick={onClose}
            disabled={submitting}
          >
            Batal
          </button>
          <div className="order-2 grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              className="btn o sm w-full sm:w-auto"
              style={{ color: '#dc2626', borderColor: '#dc2626', fontWeight: 700 }}
              disabled={submitting}
              onClick={() => void submitDecision('Ditolak')}
            >
              Ditolak (Ke SKI)
            </button>
            <button
              type="button"
              className="btn o sm w-full sm:w-auto"
              style={{ color: '#d97706', borderColor: '#d97706', fontWeight: 700 }}
              disabled={submitting}
              onClick={() => void submitDecision('Revisi')}
            >
              Revisi (Ke PIC)
            </button>
          </div>
          <button
            type="button"
            className="btn sm order-1 w-full sm:order-3 sm:w-auto"
            disabled={submitting}
            onClick={() => void submitDecision('Setuju')}
          >
            Disetujui
          </button>
        </div>
      </div>
    </div>
  );
}
