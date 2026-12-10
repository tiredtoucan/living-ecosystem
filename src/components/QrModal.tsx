'use client';

import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import qrcode from 'qrcode-generator';

export default function QrModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const url = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';

  const svg = useMemo(() => {
    if (!open || !url) return '';
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const n = qr.getModuleCount();
    const cell = 8;
    const pad = 2;
    let path = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) path += `M${(c + pad) * cell} ${(r + pad) * cell}h${cell}v${cell}h-${cell}z`;
      }
    }
    const size = (n + pad * 2) * cell;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" rx="${cell * 2}" fill="#ffffff"/><path d="${path}" fill="#0b0d26"/></svg>`;
  }, [open, url]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="qr-backdrop fixed inset-0 z-40 grid place-items-center bg-[#04050f]/60 p-4" onClick={onClose}>
      <div className="qr-card glass relative w-[min(380px,100%)] rounded-3xl p-6 text-center" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-full p-1.5 text-white/55 hover:bg-white/10 hover:text-white" aria-label="Close">
          <X size={16} />
        </button>
        <h2 className="text-[20px] font-semibold tracking-tight text-white">Drop a creature in</h2>
        <p className="mt-1 text-[13px] text-white/60">Scan, describe anything, and watch it land here live.</p>
        <div className="mx-auto mt-5 w-[min(280px,100%)] overflow-hidden rounded-2xl shadow-[0_0_60px_rgba(155,231,255,0.35)]" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-4 truncate font-mono text-[12px] text-white/45">{url.replace(/^https?:\/\//, '')}</p>
      </div>
    </div>
  );
}
