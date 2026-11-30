'use client';

import { useState, type FormEvent } from 'react';
import { Link2, Upload, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

interface EvidenceUploadModalProps {
  idJadwal: string;
  idIndikator: string;
  namaModul: string;
  deskripsiIndikator: string;
  inputType: string;
  catatanTemuan?: string | null;
  isChangeMode?: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export default function EvidenceUploadModal({
  idJadwal,
  idIndikator,
  namaModul,
  deskripsiIndikator,
  inputType,
  catatanTemuan,
  isChangeMode = false,
  onClose,
  onSuccess,
}: EvidenceUploadModalProps) {
  const isStructured = ['numeric', 'binary_score', 'risk_scale', 'pbj_matrix'].includes(
    inputType,
  );
  const [confirmChange, setConfirmChange] = useState(isChangeMode);
  const [uploadMode, setUploadMode] = useState<'file' | 'link'>('file');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [folderLabel, setFolderLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');

  // Structured input states
  const [pagu, setPagu] = useState('');
  const [realisasi, setRealisasi] = useState('');
  const [binaryScore, setBinaryScore] = useState<'1' | '0'>('1');
  const [binaryNote, setBinaryNote] = useState('');
  const [riskScale, setRiskScale] = useState<'rendah' | 'sedang' | 'tinggi'>('sedang');
  const [pbjChecks, setPbjChecks] = useState<string[]>([
    'Tepat Kualitas',
    'Tepat Jumlah',
    'Tepat Harga',
    'Tepat Penyedia & Waktu',
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const togglePbjCheck = (label: string) => {
    setPbjChecks((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');

    const formData = new FormData();
    formData.append('id_jadwal', idJadwal);
    formData.append('id_indikator', idIndikator);
    if (folderLabel.trim()) {
      formData.append('folder_label', folderLabel.trim());
    }

    const firstFile = selectedFiles[0] ?? null;
    let endpoint = '/evidence';

    if (isStructured) {
      formData.append('tipe_eviden', inputType);
      if (inputType === 'numeric') {
        const paguNum = Number(pagu || 0);
        const realNum = Number(realisasi || 0);
        const persen = paguNum > 0 ? Math.round((realNum / paguNum) * 100) : 0;
        formData.append(
          'nilai_isian',
          JSON.stringify({
            _type: 'numeric',
            pagu: paguNum,
            realisasi: realNum,
            persen,
          }),
        );
      } else if (inputType === 'binary_score') {
        formData.append(
          'nilai_isian',
          JSON.stringify({
            _type: 'binary_score',
            skor: Number(binaryScore),
            catatan: binaryNote.trim(),
          }),
        );
      } else if (inputType === 'risk_scale') {
        formData.append(
          'nilai_isian',
          JSON.stringify({ _type: 'risk_scale', level: riskScale }),
        );
      } else if (inputType === 'pbj_matrix') {
        formData.append(
          'nilai_isian',
          JSON.stringify({ _type: 'pbj_matrix', checked: pbjChecks }),
        );
      }

      if (uploadMode === 'file' && firstFile) {
        if (firstFile.size > 50 * 1024 * 1024) {
          setErrorMessage('Ukuran berkas melebihi batas maksimal 50 MB.');
          return;
        }
        formData.append('file', firstFile);
      } else if (uploadMode === 'link' && linkUrl.trim()) {
        formData.append('link_url', linkUrl.trim());
      }
    } else if (uploadMode === 'link') {
      if (!linkUrl.trim()) {
        setErrorMessage('Masukkan alamat tautan (link) eviden terlebih dahulu.');
        return;
      }
      formData.append('tipe_eviden', 'link');
      formData.append('link_url', linkUrl.trim());
      if (linkTitle.trim()) {
        formData.append('link_title', linkTitle.trim());
      }
    } else {
      if (selectedFiles.length === 0) {
        setErrorMessage('Pilih minimal satu berkas dokumen terlebih dahulu (maks. 50 MB/berkas).');
        return;
      }
      for (const file of selectedFiles) {
        if (file.size > 50 * 1024 * 1024) {
          setErrorMessage(`Ukuran berkas "${file.name}" melebihi batas maksimal 50 MB.`);
          return;
        }
      }
      formData.append('tipe_eviden', 'file');
      if (selectedFiles.length > 1) {
        endpoint = '/evidence/batch';
        for (const file of selectedFiles) {
          formData.append('files', file);
        }
      } else {
        formData.append('file', selectedFiles[0]);
      }
    }

    setSubmitting(true);
    try {
      await apiRequest(endpoint, {
        method: 'POST',
        body: formData,
      });
      onSuccess(
        catatanTemuan
          ? 'Tindak lanjut perbaikan eviden berhasil diunggah (versi baru tercatat).'
          : 'Eviden berhasil diunggah dan diajukan ke Tim SKI.',
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunggah eviden.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmChange) {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true">
        <div className="modal-card" style={{ maxWidth: 460 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
              Konfirmasi Perubahan Berkas
            </h3>
            <button type="button" onClick={onClose} style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}>
              <X size={18} />
            </button>
          </div>
          <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.55, margin: '0 0 16px' }}>
            Apakah Anda yakin ingin mengubah berkas / isian untuk{' '}
            <strong>{deskripsiIndikator}</strong>? Perubahan akan menambahkan{' '}
            <strong>versi baru</strong> dan tetap menyimpan riwayat versi sebelumnya.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn o" onClick={onClose}>
              Batal
            </button>
            <button type="button" className="btn" onClick={() => setConfirmChange(false)}>
              Ya, Ubah Berkas
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
              {catatanTemuan ? 'Tindak Lanjut Perbaikan Eviden' : 'Unggah / Isi Eviden Indikator'}
            </h3>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{namaModul}</div>
          </div>
          <button type="button" onClick={onClose} style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 13, color: '#1e293b' }}>
          <strong>Indikator:</strong> {deskripsiIndikator}
        </div>

        {catatanTemuan && (
          <div style={{ background: '#fff1f2', borderLeft: '3px solid #f43f5e', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: 12.5, color: '#9f1239' }}>
            <strong>Catatan Temuan SKI:</strong> {catatanTemuan}
          </div>
        )}

        {errorMessage && (
          <p className="notice" role="alert" style={{ marginBottom: 12 }}>
            {errorMessage}
          </p>
        )}

        <form onSubmit={handleSubmit} className="page-stack" style={{ gap: 14 }}>
          {inputType === 'numeric' && (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ev-pagu">Pagu / Target (Rp / Unit)</label>
                <input
                  id="ev-pagu"
                  type="number"
                  min={0}
                  step="any"
                  value={pagu}
                  onChange={(e) => setPagu(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="ev-realisasi">Realisasi</label>
                <input
                  id="ev-realisasi"
                  type="number"
                  min={0}
                  step="any"
                  value={realisasi}
                  onChange={(e) => setRealisasi(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {inputType === 'binary_score' && (
            <div className="page-stack" style={{ gap: 10 }}>
              <div className="field">
                <label>Status Pemenuhan KKR</label>
                <div style={{ display: 'flex', gap: 16 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                    <input
                      type="radio"
                      name="binaryScore"
                      checked={binaryScore === '1'}
                      onChange={() => setBinaryScore('1')}
                    />
                    Ya (1 - Memenuhi)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                    <input
                      type="radio"
                      name="binaryScore"
                      checked={binaryScore === '0'}
                      onChange={() => setBinaryScore('0')}
                    />
                    Tidak (0 - Belum)
                  </label>
                </div>
              </div>
              <div className="field">
                <label htmlFor="ev-bin-note">Keterangan Tambahan</label>
                <input
                  id="ev-bin-note"
                  type="text"
                  value={binaryNote}
                  onChange={(e) => setBinaryNote(e.target.value)}
                  placeholder="Opsional"
                />
              </div>
            </div>
          )}

          {inputType === 'risk_scale' && (
            <div className="field">
              <label htmlFor="ev-risk">Skala Level Risiko</label>
              <select
                id="ev-risk"
                value={riskScale}
                onChange={(e) =>
                  setRiskScale(e.target.value as 'rendah' | 'sedang' | 'tinggi')
                }
              >
                <option value="rendah">Rendah (Low Risk)</option>
                <option value="sedang">Sedang (Medium Risk)</option>
                <option value="tinggi">Tinggi (High Risk)</option>
              </select>
            </div>
          )}

          {inputType === 'pbj_matrix' && (
            <div className="field">
              <label>Matriks 4 Tepat Kepatuhan PBJ</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))', gap: 8 }}>
                {[
                  'Tepat Kualitas',
                  'Tepat Jumlah',
                  'Tepat Harga',
                  'Tepat Penyedia & Waktu',
                ].map((label) => (
                  <label key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={pbjChecks.includes(label)}
                      onChange={() => togglePbjCheck(label)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
              {isStructured ? 'Lampiran Dokumen Pendukung (Opsional)' : 'Metode Pengumpulan Eviden'}
            </div>
            <div className="upl-view-tabs" style={{ marginBottom: 10 }}>
              <button
                type="button"
                className={`upl-view-btn ${uploadMode === 'file' ? 'on' : ''}`}
                onClick={() => setUploadMode('file')}
              >
                <Upload size={14} /> Unggah Berkas
              </button>
              <button
                type="button"
                className={`upl-view-btn ${uploadMode === 'link' ? 'on' : ''}`}
                onClick={() => setUploadMode('link')}
              >
                <Link2 size={14} /> Tautan Cloud
              </button>
            </div>

            {uploadMode === 'file' ? (
              <div className="page-stack" style={{ gap: 10 }}>
                <div className="field">
                  <input
                    type="file"
                    multiple={!isChangeMode && !isStructured}
                    accept=".pdf,.xls,.xlsx,.doc,.docx"
                    onChange={(e) => {
                      const list = Array.from(e.target.files ?? []);
                      setSelectedFiles(list);
                    }}
                  />
                  <small style={{ color: '#64748b', fontSize: 11.5 }}>
                    Format didukung: PDF, Excel (.xls/.xlsx), Word (.doc/.docx). Maksimal 50 MB per berkas. Bisa memilih lebih dari 1 berkas sekaligus.
                  </small>
                </div>
                {selectedFiles.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 130, overflowY: 'auto' }}>
                    {selectedFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 8,
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          style={{
                            border: 0,
                            background: 'transparent',
                            color: '#64748b',
                            cursor: 'pointer',
                            fontWeight: 700,
                          }}
                          aria-label={`Hapus ${file.name}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="page-stack" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="ev-link-url">URL Tautan Dokumen (Google Drive / OneDrive / Dropbox)</label>
                  <input
                    id="ev-link-url"
                    type="url"
                    placeholder="https://drive.google.com/file/d/..."
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ev-link-title">Judul Tautan (Opsional)</label>
                  <input
                    id="ev-link-title"
                    type="text"
                    placeholder="Contoh: Laporan Realisasi Anggaran Q3"
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="ev-folder-label">Sub-folder / Kategori Dokumen (Opsional)</label>
            <input
              id="ev-folder-label"
              type="text"
              placeholder="Contoh: SK Tim, Laporan Bulanan, Dokumentasi"
              value={folderLabel}
              onChange={(e) => setFolderLabel(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn o" onClick={onClose} disabled={submitting}>
              Batal
            </button>
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? 'Mengunggah...' : 'Simpan & Ajukan ke SKI'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
