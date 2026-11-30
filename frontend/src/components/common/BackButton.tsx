import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

interface BackButtonProps {
  href?: string;
  label?: string;
}

export default function BackButton({
  href = '/',
  label = 'Kembali',
}: BackButtonProps) {
  return (
    <Link href={href} className="btn o sm" style={{ textDecoration: 'none' }}>
      <ChevronLeft size={14} /> {label}
    </Link>
  );
}
