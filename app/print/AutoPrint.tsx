'use client';
import { useEffect } from 'react';
export default function AutoPrint({ auto }: { auto: boolean }) {
  useEffect(() => {
    if (auto) setTimeout(() => window.print(), 300);
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') window.close(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [auto]);
  return null;
}
