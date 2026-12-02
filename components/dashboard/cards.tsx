import Link from 'next/link';
import type { ReactNode } from 'react';
import { StickyNote } from 'lucide-react';
import { ALERT_TONE, type AlertTone, type DashCategory } from '@/lib/dashboard/home';
import { CategoryIcon } from './icons';

export function DashSkeleton({ className = '' }: { className?: string }) {
  return <div className={`ps-skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

export function Sparkline({ series, label }: { series: number[]; label: string }) {
  const width = 88;
  const height = 32;
  const max = Math.max(...series, 1);
  const step = series.length > 1 ? width / (series.length - 1) : width;
  const points = series.map((value, index) => {
    const x = index * step;
    const y = height - (value / max) * (height - 4) - 2;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="dash-motion">
      <polyline
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function ProgressRing({ value, label }: { value: number; label: string }) {
  const size = 52;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circumference - (circumference * clamped) / 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="dash-motion -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--border)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

export function StatCard({
  label,
  value,
  hint,
  ring,
}: {
  label: string;
  value: string;
  hint?: string;
  /** Kept for callers. A stat card is a number, so the sparkline is not drawn. */
  series?: number[];
  ring?: number;
}) {
  return (
    <article className="flex flex-col rounded-xl border border-border bg-card p-4">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-2 text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground">{value}</p>
      {typeof ring === 'number' ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--g-150)]" role="img" aria-label={`${label} ${ring}%`}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, ring))}%` }} />
        </div>
      ) : null}
      {hint ? <p className="mt-2 text-[12px] text-muted-foreground">{hint}</p> : null}
    </article>
  );
}

const ALERT_DOT: Record<AlertTone, string> = {
  good: 'bg-[var(--ps-good)]',
  cyan: 'bg-primary',
  // The dashboard palette keeps red out; urgency reads from the label and a darker dot.
  coral: 'bg-muted-foreground',
  critical: 'bg-foreground',
};

export function AlertCard({ tone, title, detail }: { tone: AlertTone; title: string; detail: string }) {
  const style = ALERT_TONE[tone];
  return (
    <article className="flex gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ALERT_DOT[tone]}`} aria-hidden />
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground"><span className="sr-only">{style.label}. </span>{detail}</p>
      </div>
    </article>
  );
}

export function ListCard({ title, rows }: { title: string; rows: { id: string; title: string; detail: string }[] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-[14px] font-semibold text-foreground">{title}</h2>
      {rows.length === 0 ? <EmptyState title="Nothing waiting" detail="When something needs you, it will show up here." /> : (
        <ul className="mt-2 divide-y divide-border">
          {rows.map(row => (
            <li key={row.id} className="py-3">
              <p className="text-[13px] font-medium text-foreground">{row.title}</p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{row.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="py-6">
      <p className="text-[13px] font-medium text-foreground">{title}</p>
      <p className="mt-0.5 text-[13px] text-muted-foreground">{detail}</p>
    </div>
  );
}

export function TileLink({
  href,
  label,
  hint,
  category,
  badge,
  icon,
  children,
}: {
  href: string;
  label: string;
  hint?: string;
  category: DashCategory;
  badge?: number;
  icon?: 'sticky-note';
  children?: ReactNode;
}) {
  return (
    <div className="relative flex flex-col gap-2 rounded-xl border border-border bg-card">
      <Link
        href={href}
        className="flex items-center gap-3 rounded-xl p-3 text-foreground transition-colors hover:bg-muted"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          {icon === 'sticky-note' ? <StickyNote className="h-4 w-4" strokeWidth={1.75} aria-hidden /> : <CategoryIcon category={category} className="h-4 w-4" />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium">{label}</span>
          {hint ? <span className="block truncate text-[12px] text-muted-foreground">{hint}</span> : null}
        </span>
      </Link>
      {badge && badge > 0 ? (
        <span className="absolute end-3 top-3 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-medium tabular-nums text-primary-foreground">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : null}
      {children ? <div className="px-3 pb-3">{children}</div> : null}
    </div>
  );
}

export function BadgeArt({ label, earned }: { label: string; earned: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-lg border border-border px-3 py-2 ${earned ? 'bg-card' : 'bg-muted/50'}`}>
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="16" r="10" fill={earned ? 'var(--medal-first)' : 'var(--muted)'} />
        <path d="M12 24 l6 8 6-8" fill={earned ? 'var(--medal-bronze)' : 'var(--border)'} />
        <circle cx="18" cy="16" r="4" fill={earned ? 'var(--medal-first-ink)' : 'var(--muted-foreground)'} />
      </svg>
      <div>
        <p className="text-[13px] font-medium text-foreground">{label}</p>
        <p className="text-[12px] text-muted-foreground">{earned ? 'Yours' : 'Still ahead'}</p>
      </div>
    </div>
  );
}

export function InsightMap() {
  return (
    <section className="ps-surface p-4">
      <h2 className="font-heading text-xl text-foreground">Where learners are active</h2>
      <p className="mt-1 text-sm text-muted-foreground">Sample regions. A school’s own map uses only the region it has saved.</p>
      <svg viewBox="0 0 320 140" className="mt-3 h-36 w-full" role="img" aria-label="Sample map of active regions">
        <rect width="320" height="140" rx="18" fill="var(--ps-wash)" />
        <path d="M40 90 C70 40 120 30 160 55 C200 80 250 40 290 70" fill="none" stroke="var(--chart-1)" strokeWidth="8" strokeLinecap="round" />
        <circle cx="92" cy="58" r="7" fill="var(--chart-2)" />
        <circle cx="168" cy="62" r="9" fill="var(--chart-5)" />
        <circle cx="236" cy="54" r="6" fill="var(--chart-5)" />
      </svg>
    </section>
  );
}
