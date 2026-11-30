'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';

interface DocumentPreviewBodyProps {
  fileName: string;
  format: string;
  downloadPath?: string;
  externalUrl?: string;
  onDownload?: () => void;
}

const API_BASE_URL = 'http://localhost:3001';

const SUPPORTED_CLIENT_FORMATS = new Set([
  'pdf',
  'docx',
  'xlsx',
  'xls',
  'csv',
  'pptx',
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'svg',
]);

function getGoogleEmbedUrl(url: string): string | null {
  const driveFile = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (driveFile) return `https://drive.google.com/file/d/${driveFile[1]}/preview`;

  const driveOpen = url.match(/drive\.google\.com\/open\?[^#]*id=([^&#]+)/i);
  if (driveOpen) return `https://drive.google.com/file/d/${driveOpen[1]}/preview`;

  const driveFolder = url.match(/drive\.google\.com\/drive\/folders\/([^/?#]+)/i);
  if (driveFolder) {
    return `https://drive.google.com/embeddedfolderview?id=${driveFolder[1]}#grid`;
  }

  const googleDoc = url.match(
    /docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([^/?#]+)/i,
  );
  if (googleDoc) {
    return `https://docs.google.com/${googleDoc[1]}/d/${googleDoc[2]}/preview`;
  }

  return null;
}

export default function DocumentPreviewBody({
  fileName,
  format,
  downloadPath,
  externalUrl,
  onDownload,
}: DocumentPreviewBodyProps) {
  const ext = format.replace(/^\./, '').toLowerCase();
  const docxContainerRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(
    Boolean(downloadPath && !externalUrl && SUPPORTED_CLIENT_FORMATS.has(ext)),
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const [sheets, setSheets] = useState<Array<{ name: string; html: string }>>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  const [slides, setSlides] = useState<string[][]>([]);

  const embedUrl = externalUrl ? getGoogleEmbedUrl(externalUrl) : null;

  useEffect(() => {
    if (!downloadPath || externalUrl || !SUPPORTED_CLIENT_FORMATS.has(ext)) {
      return;
    }

    let active = true;
    let createdUrl: string | null = null;

    const load = async () => {
      try {
        const token = localStorage.getItem('monev_token');
        const sep = downloadPath.includes('?') ? '&' : '?';
        const res = await fetch(`${API_BASE_URL}${downloadPath}${sep}inline=1`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          throw new Error(`Gagal memuat berkas pratinjau (${res.status}).`);
        }
        const blob = await res.blob();
        if (!active) return;

        if (
          ext === 'pdf' ||
          ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)
        ) {
          createdUrl = URL.createObjectURL(blob);
          setBlobUrl(createdUrl);
        } else if (ext === 'docx') {
          const docx = await import('docx-preview');
          if (!active || !docxContainerRef.current) return;
          docxContainerRef.current.innerHTML = '';
          await docx.renderAsync(blob, docxContainerRef.current, undefined, {
            className: 'docx-inner-page',
            inWrapper: false,
          });
        } else if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
          const XLSX = await import('xlsx');
          const buffer = await blob.arrayBuffer();
          if (!active) return;
          const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
          const parsedSheets = workbook.SheetNames.map((name) => ({
            name,
            html: XLSX.utils.sheet_to_html(workbook.Sheets[name], {
              editable: false,
            }),
          }));
          setSheets(parsedSheets);
          setActiveSheetIdx(0);
        } else if (ext === 'pptx') {
          const JSZip = (await import('jszip')).default;
          const zip = await JSZip.loadAsync(blob);
          const slideNames = Object.keys(zip.files)
            .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
            .sort((a, b) => {
              const numA = parseInt(a.match(/slide(\d+)/i)?.[1] ?? '0', 10);
              const numB = parseInt(b.match(/slide(\d+)/i)?.[1] ?? '0', 10);
              return numA - numB;
            });
          const loadedSlides = await Promise.all(
            slideNames.map(async (name) => {
              const xml = await zip.files[name].async('text');
              const doc = new DOMParser().parseFromString(xml, 'application/xml');
              const paragraphs = Array.from(doc.getElementsByTagNameNS('*', 'p'));
              return paragraphs
                .map((p) =>
                  Array.from(p.getElementsByTagNameNS('*', 't'))
                    .map((t) => t.textContent ?? '')
                    .join(''),
                )
                .filter(Boolean);
            }),
          );
          if (active) setSlides(loadedSlides);
        }
      } catch (error: unknown) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Pratinjau dokumen tidak dapat dimuat.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [downloadPath, ext, externalUrl]);

  if (externalUrl) {
    if (embedUrl) {
      return (
        <iframe
          title={fileName}
          src={embedUrl}
          style={{
            width: '100%',
            height: '100%',
            minHeight: '70vh',
            border: 0,
            background: '#1e293b',
            flex: 1,
          }}
        />
      );
    }
    return (
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 24,
        }}
      >
        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
          Tautan Dokumen Eksternal ({ext.toUpperCase()})
        </div>
        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: '#006a55', fontSize: 13, wordBreak: 'break-all', display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          {externalUrl} <ExternalLink size={14} />
        </a>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="notice" role="alert">
        {errorMessage}
      </div>
    );
  }

  if (ext === 'docx') {
    return (
      <div className="fpv-docx-wrapper">
        {loading && (
          <div style={{ padding: 32, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
            Merender dokumen Word (.docx)...
          </div>
        )}
        <div ref={docxContainerRef} className="docx-viewer" />
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
        Memuat pratinjau dokumen {ext.toUpperCase()}...
      </div>
    );
  }

  if (ext === 'pdf' && blobUrl) {
    return (
      <iframe
        title={fileName}
        src={blobUrl}
        style={{
          width: '100%',
          height: '100%',
          minHeight: '75vh',
          border: 0,
          background: '#1e293b',
          flex: 1,
        }}
      />
    );
  }

  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext) && blobUrl) {
    return (
      <div style={{ flex: 1, display: 'grid', placeItems: 'center', background: '#0f172a', padding: 20 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={blobUrl}
          alt={fileName}
          style={{ maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain' }}
        />
      </div>
    );
  }

  if ((ext === 'xlsx' || ext === 'xls' || ext === 'csv') && sheets.length > 0) {
    const activeSheet = sheets[activeSheetIdx] ?? sheets[0];
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {sheets.length > 1 && (
          <div className="fpv-sheet-tabs">
            {sheets.map((sheet, idx) => (
              <button
                key={sheet.name}
                type="button"
                className={`fpv-sheet-tab ${idx === activeSheetIdx ? 'active' : ''}`}
                onClick={() => setActiveSheetIdx(idx)}
              >
                {sheet.name}
              </button>
            ))}
          </div>
        )}
        <div
          className="fpv-excel-scroll"
          dangerouslySetInnerHTML={{ __html: activeSheet.html }}
        />
      </div>
    );
  }

  if (ext === 'pptx' && slides.length > 0) {
    return (
      <div style={{ maxHeight: 500, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, background: '#f1f5f9', padding: 14, borderRadius: 10 }}>
        {slides.map((paragraphs, idx) => (
          <article
            key={idx}
            style={{
              background: '#ffffff',
              borderRadius: 8,
              padding: 20,
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 8 }}>
              Slide {idx + 1}
            </div>
            {paragraphs.map((text, pIdx) => (
              <p key={pIdx} style={{ margin: '4px 0', fontSize: 13, color: '#1e293b' }}>
                {text}
              </p>
            ))}
          </article>
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        background: '#f8fafc',
        border: '1px dashed #cbd5e1',
        borderRadius: 12,
        padding: 36,
        textAlign: 'center',
        color: '#475569',
      }}
    >
      <FileText size={32} color="#006a55" style={{ marginBottom: 8 }} />
      <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
        {fileName}
      </div>
      <div style={{ fontSize: 12.5, marginBottom: 14 }}>
        Pratinjau langsung tidak tersedia untuk format .{ext}. Silakan unduh berkas untuk membukanya.
      </div>
      {onDownload && (
        <button type="button" className="btn sm" onClick={onDownload}>
          <Download size={14} /> Unduh Sekarang
        </button>
      )}
    </div>
  );
}
