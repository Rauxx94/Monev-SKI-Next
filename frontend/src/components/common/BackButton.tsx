'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useLang } from '@/lib/i18n';

interface BackButtonProps {
  href?: string;
  label?: string;
}

export default function BackButton({
  href = '/',
  label,
}: BackButtonProps) {
  const { tr } = useLang();
  return (
    <Link href={href} className="btn o sm" style={{ textDecoration: 'none' }}>
      <ChevronLeft size={14} /> {label ?? tr('Kembali', 'Back')}
    </Link>
  );
}
