'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface LargeDatePickerProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function getTodayWib(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function formatDateLongIndo(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1] ?? ''} ${y}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export default function LargeDatePicker({
  id,
  value,
  onChange,
  placeholder = 'Pilih tanggal...',
}: LargeDatePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const todayStr = useMemo(() => getTodayWib(), []);
  const initialRef = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayStr;
  const [viewYear, setViewYear] = useState(() => Number(initialRef.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(
    () => Number(initialRef.slice(5, 7)) - 1,
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const calendarDays = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number; dateStr: string } | null> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        day,
        dateStr: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`,
      });
    }
    return cells;
  }, [viewMonth, viewYear]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayLabel = value ? formatDateLongIndo(value) : placeholder;

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        id={id}
        type="button"
        onClick={() => {
          if (!open) {
            const refDate = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayStr;
            setViewYear(Number(refDate.slice(0, 4)));
            setViewMonth(Number(refDate.slice(5, 7)) - 1);
          }
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        style={{
          width: '100%',
          minHeight: 44,
          padding: '10px 14px',
          border: '1px solid var(--bd)',
          borderRadius: 10,
          background: '#fff',
          color: value ? '#0f172a' : '#94a3b8',
          fontSize: 14,
          fontWeight: value ? 600 : 400,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <span>{displayLabel}</span>
        <Calendar size={18} color="#006a55" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pilih Tanggal"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            zIndex: 60,
            width: 344,
            maxWidth: '92vw',
            padding: 16,
            borderRadius: 16,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            boxShadow: '0 20px 44px rgba(15, 23, 42, 0.16)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Bulan sebelumnya"
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                color: '#0f172a',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={18} />
            </button>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Bulan berikutnya"
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                color: '#0f172a',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 4,
              marginBottom: 6,
            }}
          >
            {DAY_NAMES.map((dayName) => (
              <div
                key={dayName}
                style={{
                  textAlign: 'center',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#64748b',
                  padding: '4px 0',
                }}
              >
                {dayName}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 4,
            }}
          >
            {calendarDays.map((cell, index) => {
              if (!cell) {
                return <div key={`empty-${index}`} style={{ height: 42 }} />;
              }
              const isSelected = cell.dateStr === value;
              const isToday = cell.dateStr === todayStr;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    onChange(cell.dateStr);
                    setOpen(false);
                  }}
                  style={{
                    height: 42,
                    borderRadius: 10,
                    border: isToday && !isSelected ? '1.5px solid #0d9488' : '1px solid transparent',
                    background: isSelected ? '#006a55' : isToday ? '#f0fdfa' : 'transparent',
                    color: isSelected ? '#ffffff' : isToday ? '#006a55' : '#1e293b',
                    fontSize: 14.5,
                    fontWeight: isSelected || isToday ? 800 : 600,
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 14,
              paddingTop: 10,
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              onClick={() => {
                onChange(todayStr);
                setOpen(false);
              }}
              style={{
                background: '#f0fdfa',
                color: '#006a55',
                border: '1px solid rgba(13, 148, 136, 0.25)',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                background: '#f8fafc',
                color: '#475569',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
