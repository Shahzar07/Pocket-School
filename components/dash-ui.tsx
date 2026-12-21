'use client';

/**
 * Dashboard primitives.
 *
 * One vocabulary for every dashboard page, drawn from the reference design:
 * white cards on a graphite shell, hairline borders and one ink-blue accent.
 *
 * These are presentation only — no data, no fetching — so a page can adopt the
 * look without changing a line of its behaviour.
 */

import { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import { type AccentId, type TrendDirection } from '@/lib/design/chart-colours';

/* ── Page frame ──────────────────────────────────────────────── */

export function DashPage({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div data-dash-page className={`mx-auto max-w-[1400px] space-y-6 pb-12 ${className}`}>{children}</div>;
}

export function DashHeader({
  eyebrow, title, accent, description, actions,
}: {
  eyebrow?: ReactNode;
  title: string;
  /** Kept for callers. It now reads as part of the title rather than a second colour. */
  accent?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-[13px] text-muted-foreground">{eyebrow}</p>
        )}
        <h1 className="font-heading text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[28px]">
          {title}{accent && <> {accent}</>}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ── Surfaces ────────────────────────────────────────────────── */

export function Panel({
  children, className = '', padded = true,
}: { children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section data-dash-panel
      className={`rounded-2xl border border-border bg-card ${padded ? 'p-5' : ''} ${className}`}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title, meta, action,
}: { title: string; meta?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-6 items-center justify-between gap-3">
      <h2 className="text-[14px] font-semibold text-foreground">{title}</h2>
      <div className="flex shrink-0 items-center gap-3 text-[13px]">
        {meta}
        {action}
      </div>
    </div>
  );
}

/* ── Stat card ───────────────────────────────────────────────── */

export interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  /** Small status beside the label, e.g. "Active". */
  badge?: string;
  /** Progress row under the value, 0-100. */
  progress?: number;
  progressLabel?: string;
  /** Link row under the value, mutually exclusive with progress. */
  href?: string;
  hrefLabel?: string;
  index?: number;
  /** Kept for callers. Stat cards are numbers, so the tone no longer paints the card. */
  tone?: AccentId;
  /** Movement since the previous reading. */
  trend?: { direction: TrendDirection; label: string };
  /** Tighter padding for a dense grid. */
  size?: 'regular' | 'compact';
}

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus } as const;

export function StatCard({
  label, value, badge, progress, progressLabel, href, hrefLabel, trend, size = 'regular',
}: StatCardProps) {
  const TrendIcon = trend ? TREND_ICON[trend.direction] : null;
  const trendColour = trend?.direction === 'up' ? 'text-[var(--ps-good)]' : 'text-muted-foreground';
  const compact = size === 'compact';
  return (
    <div data-metric className={`flex flex-col rounded-2xl border border-border bg-card ${compact ? 'p-4' : 'p-5'}`}>
      <div className="flex items-center gap-2">
        <span className="truncate text-[13px] text-muted-foreground">{label}</span>
        {badge && (
          <span className="ms-auto inline-flex shrink-0 items-center gap-1.5 text-[12px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--ps-good)]" aria-hidden />{badge}
          </span>
        )}
      </div>

      <p className={`${compact ? 'mt-2 text-[24px]' : 'mt-3 text-[28px]'} font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums`}>
        {value}
      </p>

      {trend && TrendIcon && (
        <p className={`mt-2 inline-flex items-center gap-1 text-[12px] ${trendColour}`}>
          <TrendIcon className="h-3.5 w-3.5" aria-hidden />
          {trend.label}
        </p>
      )}

      {typeof progress === 'number' && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[12px] text-muted-foreground">
            <span>{progressLabel ?? 'Progress'}</span>
            <span className="text-foreground tabular-nums">{Math.round(progress)}%</span>
          </div>
          <ProgressBar value={progress} />
        </div>
      )}

      {href && (
        <Link
          href={href}
          className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline"
        >
          {hrefLabel ?? 'View all'} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

/* ── Bits ────────────────────────────────────────────────────── */

export function ProgressBar({ value, className = '' }: { value: number; className?: string; tone?: AccentId }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-[var(--g-150)] ${className}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Segmented<T extends string>({
  options, value, onChange,
}: { options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5">
      {options.map(o => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={`h-7 rounded-md px-3 text-[12px] font-medium transition-colors ${
            value === o.id
              ? 'bg-card text-foreground shadow-[0_0_0_1px_var(--border)]'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Round-cornered avatar tile used in list rows, initials derived from a name. */
export function Initials({ name, className = '' }: { name: string; className?: string }) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  return (
    <span
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-[12px] font-medium text-muted-foreground ${className}`}
    >
      {letters}
    </span>
  );
}

/** A single row inside a Panel list — icon/initials, title, subtitle, trailing. */
export function ListRow({
  leading, title, subtitle, trailing, href,
}: {
  leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; href?: string;
}) {
  const inner = (
    <div className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted">
      {leading}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-foreground">{title}</p>
        {subtitle && <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{subtitle}</p>}
      </div>
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}

/** Stacked proportion bar with a legend, as in the reference breakdown card. */
export function StackedBar({
  segments,
}: { segments: { label: string; value: number; className: string }[] }) {
  const total = segments.reduce((n, s) => n + s.value, 0) || 1;
  return (
    <div>
      <div className="flex h-7 rounded-lg overflow-hidden gap-0.5">
        {segments.map(s => (
          <div
            key={s.label}
            className={s.className}
            style={{ width: `${(s.value / total) * 100}%` }}
            title={`${s.label}: ${s.value}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3">
        {segments.map(s => (
          <span key={s.label} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className={`w-2 h-2 rounded-sm ${s.className}`} />{s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Empty state used inside panels and tables. */
export function EmptyState({
  icon: Icon, title, body, action,
}: { icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="py-10 text-center">
      <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-lg bg-muted">
        <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
      </span>
      <p className="text-[14px] font-medium text-foreground">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Table shell — header row styling and horizontal scroll in one place. */
export function DataTable({
  head, children, minWidth = 860,
}: { head: ReactNode; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto -mx-5 px-5">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead>
          <tr className="text-left text-[12px] text-muted-foreground border-b border-border">
            {head}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}
