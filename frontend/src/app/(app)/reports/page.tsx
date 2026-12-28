'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Printer, X } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { useAppProfile } from '@/components/layout/AppShell';
import { API_BASE_URL, apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { classifyReviewNote } from '@/lib/review-notes';

interface ReportModuleRow {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  total_indikator: number;
  filled_count: number;
  evidence_count: number;
  is_approved: boolean;
  is_waiting_pimpinan: boolean;
  poin_rekomendasi: string | null;
  keputusan_pimpinan: string | null;
  schedules?: Array<{
    id_jadwal: string;
    nama_periode: string;
    tahun: number;
  }>;
}

interface ReportSummaryModalData {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  rekomendasi: {
    poin_rekomendasi: string;
    keputusan_pimpinan: string | null;
    catatan_disposisi: string | null;
    nama_ketua: string;
    nama_pimpinan: string | null;
  } | null;
  rows: Array<{
    nomor_urut: number;
    deskripsi_indikator: string;
    nama_file: string;
    versi: number;
    waktu_unggah?: string | null;
    status_eviden: string;
    status_kesesuaian?: string | null;
    nama_pic: string;
    catatan_temuan: string;
  }>;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTanggalIndo(date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'f':
    case 's':
      return 'Disetujui Pimpinan';
    case 'p':
      return 'Disetujui Pimpinan';
    case 'a':
      return 'Disetujui Ketua SKI';
    case 'o':
      return 'Sesuai (Proses)';
    case 'r':
      return 'Perlu Revisi';
    case 'u':
      return 'Menunggu Review';
    default:
      return 'Belum Selesai';
  }
}

function buildOfficialReportHtml(
  summary: ReportSummaryModalData,
  isApproved: boolean,
  previewOnly: boolean,
): string {
  const todayStr = formatTanggalIndo();
  const curYear = new Date().getFullYear();
  const safeTitle = escapeHtml(summary.nama_modul);
  const safeUnit = escapeHtml(summary.nama_unit || '-');
  const rec = summary.rekomendasi;

  const rowsHtml = summary.rows
    .map((r) => {
      const hasFile = r.nama_file && r.nama_file !== '-';
      const dateText = r.waktu_unggah
        ? formatTanggalIndo(new Date(r.waktu_unggah))
        : '';
      const evLabel = hasFile
        ? `${escapeHtml(r.nama_file)}<br><small style="color:#64748b">v${r.versi}${dateText ? ` · ${escapeHtml(dateText)}` : ''}</small>`
        : '<i style="color:#94a3b8">(Belum diunggah)</i>';
      const revStatus =
        r.status_kesesuaian === 'sesuai'
          ? 'Sesuai'
          : r.status_kesesuaian === 'tidak_sesuai'
            ? 'Tidak Sesuai'
            : '-';
      const parsedNote = classifyReviewNote(r.catatan_temuan);
      const noteHtml = parsedNote
        ? `<br><small style="color:${parsedNote.source === 'pimpinan' ? '#b45309' : '#9f1239'}"><b>${escapeHtml(parsedNote.label)}:</b> ${escapeHtml(parsedNote.text)}</small>`
        : '';
      const revLabel =
        revStatus !== '-' || noteHtml
          ? `${escapeHtml(revStatus)}${noteHtml}`
          : '-';

      return `<tr>
        <td style="text-align:center">${r.nomor_urut}</td>
        <td><b>${escapeHtml(r.deskripsi_indikator)}</b></td>
        <td>${evLabel}</td>
        <td>${revLabel}</td>
        <td style="text-align:center;font-weight:700">${escapeHtml(getStatusLabel(r.status_eviden))}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Laporan Pengawasan SKI - ${safeTitle}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: ${previewOnly ? '18px' : '24px'}; font-size: 10.5pt; line-height: 1.45; background: #fff; }
  .kop { border-bottom: 3px double #0f172a; padding-bottom: 10px; margin-bottom: 16px; text-align: center; }
  .kop h2 { margin: 0; font-size: 12pt; letter-spacing: .04em; color: #0f172a; }
  .kop h3 { margin: 2px 0; font-size: 13.5pt; color: #006a55; }
  .kop p { margin: 2px 0 0; font-size: 9pt; color: #475569; }
  .title-doc { text-align: center; margin-bottom: 16px; }
  .title-doc h1 { margin: 0; font-size: 12.5pt; text-decoration: underline; letter-spacing: .03em; }
  .title-doc .nomor { font-size: 9.5pt; color: #475569; margin-top: 3px; }
  .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 10pt; }
  .meta-table td { padding: 3px 4px; vertical-align: top; }
  .meta-table .lbl { width: 210px; color: #334155; font-weight: 600; }
  .meta-table .colon { width: 12px; }
  .box-dispo { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 8px; padding: 12px 14px; margin-bottom: 14px; }
  .box-dispo h4 { margin: 0 0 6px; font-size: 10.5pt; color: #006a55; }
  .data-table { width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 9.5pt; }
  .data-table th, .data-table td { border: 1px solid #cbd5e1; padding: 7px 8px; vertical-align: top; }
  .data-table th { background: #f1f5f9; text-align: left; font-weight: 700; color: #0f172a; }
  .ttd-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; page-break-inside: avoid; }
  .ttd-box { text-align: center; font-size: 10pt; }
  .ttd-space { height: 74px; display: flex; align-items: center; justify-content: center; }
  .stamp-badge { border: 2px solid #0d9488; color: #0d9488; font-weight: 800; font-size: 8.5pt; padding: 4px 10px; border-radius: 6px; transform: rotate(-4deg); display: inline-block; letter-spacing: .04em; }
  .footer-note { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 8.5pt; color: #64748b; text-align: center; }
  @media print { .no-print { display: none !important; } body { padding: 0; } }
</style>
</head>
<body>
  ${previewOnly
      ? ''
      : `<div class="no-print" style="position:sticky;top:0;background:#0f172a;color:#fff;padding:12px 18px;border-radius:10px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 4px 12px rgba(0,0,0,.2)">
          <div><b>Pratinjau Cetak Laporan Resmi SKI</b></div>
          <div style="display:flex;gap:8px">
            <button onclick="window.print()" style="background:#0d9488;color:#fff;border:none;padding:7px 16px;border-radius:6px;font-weight:700;cursor:pointer">Cetak PDF</button>
            <button onclick="window.close()" style="background:#475569;color:#fff;border:none;padding:7px 14px;border-radius:6px;cursor:pointer">Tutup</button>
          </div>
        </div>`
    }
  <div class="kop">
    <h2>KEMENTERIAN KESEHATAN REPUBLIK INDONESIA</h2>
    <h3>BALAI BESAR PELATIHAN KESEHATAN (BBPK) JAKARTA</h3>
    <p>Jl. Hang Jebat III Blok F3, Kebayoran Baru, Jakarta Selatan 12120 · Telp: (021) 7244415 · Laman: bbpkjakarta.kemkes.go.id</p>
  </div>

  <div class="title-doc">
    <h1>LAPORAN HASIL PENGAWASAN KEPATUHAN INTERNAL (SKI)</h1>
    <div class="nomor">Nomor Dokumen: BBPK/SKI/MODUL-${escapeHtml(summary.id_modul)}/${curYear}</div>
  </div>

  <table class="meta-table">
    <tr><td class="lbl">Modul Pengawasan</td><td class="colon">:</td><td><b>${safeTitle}</b></td></tr>
    <tr><td class="lbl">Unit Kerja Pelaksana (PIC)</td><td class="colon">:</td><td>${safeUnit}</td></tr>
    <tr><td class="lbl">Status Verifikasi &amp; Approval</td><td class="colon">:</td><td><b>${isApproved ? 'Disetujui Penuh oleh Kepala BBPK (Tuntas &amp; Siap Lapor Itjen)' : 'Dalam Proses Pengawasan'}</b></td></tr>
    <tr><td class="lbl">Tanggal Pengesahan</td><td class="colon">:</td><td>${escapeHtml(todayStr)}</td></tr>
  </table>

  <div class="box-dispo">
    <h4>I. Rekomendasi Resmi Tim Satuan Kepatuhan Internal (SKI)</h4>
    <div style="font-style:${rec?.poin_rekomendasi ? 'normal' : 'italic'}">
      ${rec?.poin_rekomendasi ? escapeHtml(rec.poin_rekomendasi) : 'Seluruh bukti pemenuhan butir indikator telah diverifikasi secara objektif dan dinyatakan memenuhi standar kepatuhan BBPK Jakarta.'}
    </div>
  </div>

  <div class="box-dispo" style="background:#f0fdf4;border-color:#86efac">
    <h4 style="color:#16a34a">II. Lembar Disposisi &amp; Penetapan Kepala BBPK Jakarta</h4>
    <div style="color:#14532d">
      <b>Keputusan:</b> ${escapeHtml(rec?.keputusan_pimpinan || (isApproved ? 'Disetujui' : 'Menunggu Penetapan'))}<br/>
      ${rec?.catatan_disposisi
      ? `<div style="margin-top:4px"><b>Catatan Disposisi:</b> ${escapeHtml(rec.catatan_disposisi)}</div>`
      : '<div style="margin-top:4px;font-style:italic">Dokumen hasil evaluasi kepatuhan disetujui untuk diunggah pada formulir Inspektorat Jenderal Kemenkes RI.</div>'
    }
    </div>
  </div>

  <div style="font-weight:700;font-size:10pt;color:#0f172a;margin-bottom:6px;text-transform:uppercase">
    III. Matriks Butir Indikator &amp; Hasil Evaluasi Bukti Kepatuhan
  </div>
  <table class="data-table">
    <thead>
      <tr>
        <th style="width:28px;text-align:center">No</th>
        <th>Butir Tagihan / Indikator</th>
        <th style="width:26%">Dokumen Bukti (Eviden)</th>
        <th style="width:18%">Hasil Verifikasi SKI</th>
        <th style="width:15%;text-align:center">Status Akhir</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="ttd-grid">
    <div class="ttd-box">
      <div>Disahkan oleh,<br/><b>Kepala Balai Besar Pelatihan Kesehatan Jakarta</b></div>
      <div class="ttd-space">
        <div class="stamp-badge">DIGITAL SIGNED<br/><small>${escapeHtml(todayStr)}</small></div>
      </div>
      <div><b>${escapeHtml(rec?.nama_pimpinan || 'Kepala BBPK Jakarta')}</b></div>
    </div>
    <div class="ttd-box">
      <div>Jakarta, ${escapeHtml(todayStr)}<br/><b>Ketua Tim Satuan Kepatuhan Internal (SKI)</b></div>
      <div class="ttd-space">
        <div class="stamp-badge">VALIDATED SKI<br/><small>${escapeHtml(todayStr)}</small></div>
      </div>
      <div><b>${escapeHtml(rec?.nama_ketua || 'Ketua SKI BBPK')}</b></div>
    </div>
  </div>

  <div class="footer-note">
    Dokumen resmi ini diterbitkan secara elektronik oleh Sistem Monitoring &amp; Evaluasi SKI Balai Besar Pelatihan Kesehatan Jakarta
    sebagai bukti kepatuhan internal untuk pelaporan ke Inspektorat Jenderal Kementerian Kesehatan Republik Indonesia.
  </div>
</body>
</html>`;
}

export default function ReportsPage() {
  const { tr } = useLang();
  const canDownload = Boolean(useAppProfile()?.permissions.exp.can_download);
  const [modules, setModules] = useState<ReportModuleRow[]>([]);
  const [selectedJadwalMap, setSelectedJadwalMap] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'all' | 'ready' | 'empty'>('all');
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    html: string;
    printHtml: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<ReportModuleRow[]>('/reports/modules')
      .then((res) => {
        if (active) setModules(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat daftar laporan.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    const ready = modules.filter((m) => m.is_approved).length;
    const empty = modules.filter((m) => m.evidence_count === 0).length;
    return { total: modules.length, ready, empty };
  }, [modules]);

  const filtered = useMemo(() => {
    if (tab === 'ready') return modules.filter((m) => m.is_approved);
    if (tab === 'empty') return modules.filter((m) => m.evidence_count === 0);
    return modules;
  }, [modules, tab]);

  const handleOpenReport = async (mod: ReportModuleRow, previewOnly: boolean) => {
    setErrorMessage('');
    const jadwalId = selectedJadwalMap[mod.id_modul] ?? mod.schedules?.[0]?.id_jadwal;
    const qs = jadwalId ? `?id_jadwal=${encodeURIComponent(jadwalId)}` : '';
    try {
      const data = await apiRequest<ReportSummaryModalData>(
        `/reports/modules/${mod.id_modul}/summary${qs}`,
      );
      const printHtml = buildOfficialReportHtml(data, mod.is_approved, false);
      if (previewOnly) {
        setPreviewDoc({
          title: `Pratinjau Laporan: ${data.nama_modul}`,
          html: buildOfficialReportHtml(data, mod.is_approved, true),
          printHtml,
        });
        return;
      }
      const printWin = window.open('', '_blank', 'width=980,height=780');
      if (!printWin) {
        setErrorMessage('Pop-up diblokir browser. Gunakan tombol Pratinjau lalu Cetak PDF.');
        return;
      }
      printWin.document.open();
      printWin.document.write(printHtml);
      printWin.document.close();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat laporan modul.',
      );
    }
  };

  const handleDownloadCsv = async (mod: ReportModuleRow) => {
    setErrorMessage('');
    const jadwalId = selectedJadwalMap[mod.id_modul] ?? mod.schedules?.[0]?.id_jadwal;
    const qs = jadwalId ? `?id_jadwal=${encodeURIComponent(jadwalId)}` : '';
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(`${API_BASE_URL}/reports/modules/${mod.id_modul}/csv${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengekspor CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Laporan_${mod.nama_modul.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengekspor CSV.',
      );
    }
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Ekspor Laporan Akhir', 'Export Final Reports')}</h1>
          <p>{tr('Pratinjau laporan kepatuhan resmi SKI BBPK Jakarta, cetak PDF, atau ekspor CSV.', 'Preview official SKI BBPK Jakarta compliance reports, print PDF, or export CSV.')}</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12 }}>
        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Total Modul Pengawasan', 'Total Supervision Modules')}</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
            {counts.total} <span style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>{tr('modul', 'modules')}</span>
          </div>
        </div>
        <div className="card" style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }}>
          <div style={{ fontSize: 12, color: '#15803d', fontWeight: 600 }}>{tr('Modul Selesai Disetujui (Siap Ekspor)', 'Approved Modules (Ready to Export)')}</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#16a34a', marginTop: 4 }}>
            {counts.ready} <span style={{ fontSize: 13, fontWeight: 500, color: '#15803d' }}>{tr('modul tuntas', 'completed')}</span>
          </div>
        </div>
        <div className="card" style={{ background: '#fffbeb', borderColor: '#fde68a' }}>
          <div style={{ fontSize: 12, color: '#b45309', fontWeight: 600 }}>Belum Ada Berkas Eviden</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#d97706', marginTop: 4 }}>
            {counts.empty} <span style={{ fontSize: 13, fontWeight: 500, color: '#b45309' }}>modul</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn sm ${tab === 'all' ? '' : 'o'}`}
          onClick={() => setTab('all')}
        >
          Semua Modul ({counts.total})
        </button>
        <button
          type="button"
          className={`btn sm ${tab === 'ready' ? '' : 'o'}`}
          onClick={() => setTab('ready')}
          style={{
            borderColor: '#16a34a',
            ...(tab === 'ready' ? { background: '#16a34a', color: '#fff' } : { color: '#16a34a' }),
          }}
        >
          Selesai Disetujui ({counts.ready})
        </button>
        <button
          type="button"
          className={`btn sm ${tab === 'empty' ? '' : 'o'}`}
          onClick={() => setTab('empty')}
        >
          Belum Ada Eviden ({counts.empty})
        </button>
      </div>

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat data laporan...</p>
        ) : filtered.length === 0 ? (
          <p className="empty-state">Tidak ada modul pada filter ini.</p>
        ) : (
          <>
            <div className="flex flex-col gap-3 md:hidden">
              {filtered.map((m) => {
                const pct =
                  m.total_indikator > 0
                    ? Math.round((m.filled_count / m.total_indikator) * 100)
                    : 0;
                return (
                  <div
                    key={m.id_modul}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">{m.nama_modul}</div>
                        <div className="text-xs text-slate-500">PIC: {m.nama_unit}</div>
                      </div>
                      <span
                        className={`tag shrink-0 ${m.is_approved ? 'ok' : m.is_waiting_pimpinan ? 'warn' : ''}`}
                      >
                        {m.is_approved
                          ? 'Selesai (Disetujui)'
                          : m.is_waiting_pimpinan
                            ? 'Menunggu Pimpinan'
                            : m.evidence_count > 0
                              ? `${m.evidence_count} eviden (Proses SKI)`
                              : 'Belum ada'}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <div>
                        <span className="block text-[11px] text-slate-400">Indikator</span>
                        <span className="font-semibold text-slate-800">
                          {m.total_indikator} Indikator
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-400">Kelengkapan</span>
                        <span className="font-semibold text-slate-800">
                          {m.filled_count}/{m.total_indikator} ({pct}%)
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      {m.evidence_count > 0 ? (
                        <div className="flex flex-col gap-2">
                          {m.schedules && m.schedules.length > 1 && (
                            <select
                              aria-label={`Pilih periode laporan ${m.nama_modul}`}
                              value={selectedJadwalMap[m.id_modul] ?? m.schedules[0]?.id_jadwal ?? ''}
                              onChange={(e) =>
                                setSelectedJadwalMap((prev) => ({
                                  ...prev,
                                  [m.id_modul]: e.target.value,
                                }))
                              }
                              className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                            >
                              {m.schedules.map((sch) => (
                                <option key={sch.id_jadwal} value={sch.id_jadwal}>
                                  {sch.nama_periode} {sch.tahun}
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn o sm flex-1 justify-center"
                              onClick={() => void handleOpenReport(m, true)}
                            >
                              <Eye size={13} /> Pratinjau
                            </button>
                            <button
                              type="button"
                              className="btn sm flex-1 justify-center"
                              onClick={() => void handleOpenReport(m, false)}
                            >
                              <Printer size={13} /> Ekspor PDF
                            </button>
                            {canDownload && (
                              <button
                                type="button"
                                className="btn o sm"
                                onClick={() => void handleDownloadCsv(m)}
                              >
                                <Download size={13} /> CSV
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Belum ada eviden</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="table-wrap hidden md:block">
              <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Modul &amp; Satker PIC</th>
                  <th>Indikator</th>
                  <th>Status Evaluasi</th>
                  <th>Kelengkapan</th>
                  <th style={{ textAlign: 'right' }}>Ekspor</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => {
                  const pct =
                    m.total_indikator > 0
                      ? Math.round((m.filled_count / m.total_indikator) * 100)
                      : 0;
                  return (
                    <tr key={m.id_modul}>
                      <td>
                        <strong>{m.nama_modul}</strong>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          PIC: {m.nama_unit}
                        </div>
                      </td>
                      <td>{m.total_indikator} Indikator</td>
                      <td>
                        <span className={`tag ${m.is_approved ? 'ok' : m.is_waiting_pimpinan ? 'warn' : ''}`}>
                          {m.is_approved
                            ? 'Selesai (Disetujui)'
                            : m.is_waiting_pimpinan
                              ? 'Menunggu Pimpinan'
                              : m.evidence_count > 0
                                ? `${m.evidence_count} eviden (Proses SKI)`
                                : 'Belum ada'}
                        </span>
                      </td>
                      <td>
                        <strong>
                          {m.filled_count} / {m.total_indikator} Indikator Terisi
                        </strong>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {pct}% kelengkapan tugas
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {m.evidence_count > 0 ? (
                          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                            {m.schedules && m.schedules.length > 1 && (
                              <select
                                aria-label={`Pilih periode laporan ${m.nama_modul}`}
                                value={selectedJadwalMap[m.id_modul] ?? m.schedules[0]?.id_jadwal ?? ''}
                                onChange={(e) =>
                                  setSelectedJadwalMap((prev) => ({
                                    ...prev,
                                    [m.id_modul]: e.target.value,
                                  }))
                                }
                                style={{
                                  height: 30,
                                  padding: '0 8px',
                                  borderRadius: 8,
                                  border: '1px solid #cbd5e1',
                                  fontSize: 12,
                                  background: '#fff',
                                  color: '#0f172a',
                                }}
                              >
                                {m.schedules.map((sch) => (
                                  <option key={sch.id_jadwal} value={sch.id_jadwal}>
                                    {sch.nama_periode} {sch.tahun}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              className="btn o sm"
                              onClick={() => void handleOpenReport(m, true)}
                            >
                              <Eye size={13} /> Pratinjau
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => void handleOpenReport(m, false)}
                            >
                              <Printer size={13} /> Ekspor PDF
                            </button>
                            {canDownload && (
                              <button
                                type="button"
                                className="btn o sm"
                                onClick={() => void handleDownloadCsv(m)}
                              >
                                <Download size={13} /> CSV
                              </button>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>Belum ada eviden</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {previewDoc && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 1020, width: '96vw' }}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
              <h3 className="m-0 min-w-0 flex-1 text-base font-extrabold text-slate-900">
                {previewDoc.title}
              </h3>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <button
                  type="button"
                  className="btn sm flex-1 justify-center sm:flex-initial"
                  onClick={() => {
                    const win = window.open('', '_blank', 'width=980,height=780');
                    if (win) {
                      win.document.open();
                      win.document.write(previewDoc.printHtml);
                      win.document.close();
                    }
                  }}
                >
                  <Printer size={14} /> Cetak / Simpan PDF
                </button>
                <button
                  type="button"
                  className="modal-close shrink-0"
                  onClick={() => setPreviewDoc(null)}
                  style={{ border: 0, background: 'none', cursor: 'pointer' }}
                  aria-label="Tutup pratinjau"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <iframe
              sandbox=""
              srcDoc={previewDoc.html}
              title={previewDoc.title}
              style={{
                width: '100%',
                height: '68vh',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                background: '#fff',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
