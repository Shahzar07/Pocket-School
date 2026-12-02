'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, QrCode } from 'lucide-react';
import { studentJoinUrl } from '@/lib/student-number';

export function StudentPassCard({
  name,
  level,
  code,
}: {
  name: string;
  level: string;
  code: string;
}) {
  const [copied, setCopied] = useState<'code' | 'link' | ''>('');
  const [origin, setOrigin] = useState('https://poketschool.ai');
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const joinUrl = code ? studentJoinUrl(origin, code) : '';

  const copy = async (value: string, kind: 'code' | 'link') => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(kind);
    window.setTimeout(() => setCopied(''), 1600);
  };

  const download = async () => {
    if (!joinUrl) return;
    const QRCode = (await import('qrcode')).default;
    const dataUrl = await QRCode.toDataURL(joinUrl, { margin: 1, width: 640, color: { dark: '#15171B', light: '#FFFFFF' } });
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `${code || 'poket-student'}.png`;
    anchor.click();
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5" aria-label="Student pass">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold text-foreground">Student pass</h2>
        <span className="text-[12px] text-muted-foreground">For parent links</span>
      </div>
      {/* The pass is drawn as the physical card it stands for. It keeps its own ink in both themes. */}
      <div
        className="relative overflow-hidden rounded-[14px] p-5 text-[#f3f4f6] shadow-[0_1px_2px_rgba(0,0,0,0.12),0_12px_28px_-12px_rgba(0,0,0,0.45)]"
        style={{ background: 'linear-gradient(160deg, #23262c 0%, #16181c 100%)', aspectRatio: '1.586 / 1' }}
      >
        <div aria-hidden className="absolute inset-y-0 start-0 w-1 bg-[#4b9be6]" />
        <div className="flex h-full flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] text-[#9aa0aa]">Poket School</p>
              <p className="mt-2 truncate text-[18px] font-semibold leading-tight">{name || 'Student'}</p>
              <p className="mt-0.5 truncate text-[13px] text-[#b6bbc4]">{level || 'Learner'}</p>
            </div>
            <div className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-lg bg-white p-1.5">
              {joinUrl ? <QRCodeSVG value={joinUrl} size={64} fgColor="#15171b" bgColor="#FFFFFF" /> : <QrCode className="h-8 w-8 text-[#15171b]/30" />}
            </div>
          </div>
          <div>
            <p className="text-[11px] text-[#9aa0aa]">Student number</p>
            <p className="mt-0.5 font-mono text-[17px] tracking-[0.08em] tabular-nums">{code || 'PS-····-····'}</p>
          </div>
        </div>
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
        A parent scans this code to ask for a link. You confirm it, or your institution admin does if you are under 13.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy(code, 'code')} disabled={!code} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50">
          {copied === 'code' ? <Check className="h-4 w-4" strokeWidth={1.75} /> : <Copy className="h-4 w-4" strokeWidth={1.75} />}
          {copied === 'code' ? 'Copied' : 'Copy number'}
        </button>
        <button type="button" onClick={() => void copy(joinUrl, 'link')} disabled={!joinUrl} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50">
          {copied === 'link' ? <Check className="h-4 w-4" strokeWidth={1.75} /> : <QrCode className="h-4 w-4" strokeWidth={1.75} />}
          {copied === 'link' ? 'Copied' : 'Copy link'}
        </button>
        <button type="button" onClick={() => void download()} disabled={!joinUrl} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50">
          <Download className="h-4 w-4" strokeWidth={1.75} /> QR code
        </button>
      </div>
    </section>
  );
}
