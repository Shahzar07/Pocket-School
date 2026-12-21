'use client';

import { useTranslation } from 'react-i18next';
import { DeskArt } from './desk-art';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, ArrowRight, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { authedFetch } from '@/lib/api-client';
import { BROADCAST_CATEGORIES, DESK_QUEUES } from '@/lib/admin/desk';
import { DEFAULT_FLAGS, FEATURE_FLAG_LABELS, FEATURE_FLAGS, type FeatureFlag } from '@/lib/feature-flags';
import { Sparkline, TileLink } from '@/components/dashboard';
import { SafeLineBanner } from '@/components/safety/safeline-banner';
import { ActionCentreWidget } from '@/components/admin/action-centre/action-centre-widget';
import { useAuthSTORE } from '@/hooks/use-auth';

const ActivityChart = lazy(() => import('./activity-chart'));

type Row = { id: string; title: string; detail: string };
type Snapshot = {
  setupNeeded?: boolean;
  message?: string;
  comingSoon?: boolean;
  staffRole?: string | null;
  scope?: string;
  identityHidden?: boolean;
  counts?: Record<string, number>;
  queues?: Record<string, Row[]>;
  refunds?: Row[];
  kpis?: { signups: number; active: number; revenue: number; alerts: number; reports: number; slaBreaches: number };
  series?: { signups: number[]; alerts: number[] };
  flags?: { id: string; on: boolean }[];
  helplines?: { id: string; country: string; name: string; number: string }[];
  rota?: { timezone: string; slots: number };
  termsVersion?: string;
};

const TILES: { id: string; label: string; href: string; hint: string; category: 'people' | 'learning' | 'payments' | 'safety' | 'insights' | 'settings' | 'community' | 'careers' }[] = [
  { id: 'books', label: 'AI Book Creator', href: '/dashboard/admin/books', hint: 'Write, cover, and publish to PoketReads', category: 'learning' },
  { id: 'tasks', label: 'Action Centre', href: '/dashboard/admin/tasks', hint: 'Waiting tasks and SLA clocks', category: 'safety' },
  { id: 'queues', label: 'Queues', href: '/dashboard/admin/queues', hint: 'What needs a decision', category: 'safety' },
  { id: 'users', label: 'People', href: '/dashboard/admin/users', hint: 'Roles, tiers, suspension', category: 'people' },
  { id: 'institutions', label: 'Institutions', href: '/dashboard/admin/institutions', hint: 'Schools and approvals', category: 'people' },
  { id: 'courses', label: 'Courses', href: '/dashboard/admin/courses', hint: 'ET AI and the catalogue', category: 'learning' },
  { id: 'funnels', label: 'Landing pages', href: '/dashboard/admin/funnels', hint: 'Draft, preview, and publish', category: 'learning' },
  { id: 'payments', label: 'Payments', href: '/dashboard/admin/payments', hint: 'Subscriptions and pricing', category: 'payments' },
  { id: 'finance', label: 'Refunds', href: '/dashboard/admin/finance', hint: 'Family billing and refunds', category: 'payments' },
  { id: 'partners', label: 'Perks', href: '/dashboard/admin/partners', hint: 'Cards, student ID, merchants', category: 'payments' },
  { id: 'safety', label: 'Safety Desk', href: '/dashboard/admin/safety-desk', hint: 'Tickets and the on-call rota', category: 'safety' },
  { id: 'amber', label: 'Amber', href: '/dashboard/admin/emergency', hint: 'Publish approvals', category: 'safety' },
  { id: 'network', label: 'Network', href: '/dashboard/admin/moderation', hint: 'Reports, strikes, appeals', category: 'community' },
  { id: 'founders', label: 'Founders', href: '/dashboard/network', hint: 'Groups and founders', category: 'community' },
  { id: 'progress', label: 'Progress', href: '/dashboard/institution/progress', hint: 'Alerts and accountability', category: 'insights' },
  { id: 'alumni', label: 'Alumni', href: '/dashboard/institution/alumni', hint: 'Career desk and extras', category: 'careers' },
  { id: 'pulse', label: 'Insights', href: '/dashboard/admin/pulse', hint: 'Signups, revenue, SLA', category: 'insights' },
  { id: 'platform', label: 'Platform', href: '/dashboard/admin/platform', hint: 'Flags, broadcast, helplines', category: 'settings' },
  { id: 'activity', label: 'Activity', href: '/dashboard/admin/activity', hint: 'Audit chain export', category: 'insights' },
];

const buttonClass = 'inline-flex min-h-12 items-center rounded-full bg-secondary px-4 text-sm font-semibold text-foreground';
const fieldClass = 'min-h-12 w-full rounded-2xl border border-border bg-card px-3 text-sm';

export function AdminDesk({ view }: { view: 'home' | 'queues' | 'platform' | 'pulse' }) {
  const { t } = useTranslation();
  const { profile } = useAuthSTORE();
  const [desk, setDesk] = useState<Snapshot | null>(null);
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ users: Row[]; institutions: Row[]; tickets: Row[] } | null>(null);
  const [reason, setReason] = useState('');

  const [failed, setFailed] = useState(false);
  const searchId = useRef(0);
  const load = () => {
    setFailed(false);
    authedFetch('/api/admin/desk')
      .then(data => setDesk(data as Snapshot))
      .catch(() => { setDesk(null); setFailed(true); });
  };

  useEffect(() => { load(); }, []);

  const act = (body: Record<string, unknown>) => {
    if (desk?.setupNeeded) return;
    authedFetch('/api/admin/desk', { method: 'POST', body: JSON.stringify(body) })
      .then(data => {
        setNote(data.setupNeeded ? String(data.message || '') : data.comingSoon ? 'This admin tool is coming soon.' : 'Saved. Nothing was granted beyond this decision.');
        load();
      })
      .catch(error => setNote(error instanceof Error ? error.message : 'That action did not save.'));
  };

  const search = () => {
    const request = ++searchId.current;
    setHits(null);
    setNote('');
    authedFetch(`/api/admin/desk?q=${encodeURIComponent(query)}`)
      .then(data => request === searchId.current && setHits({
        users: Array.isArray(data.users) ? data.users as Row[] : [],
        institutions: Array.isArray(data.institutions) ? data.institutions as Row[] : [],
        tickets: Array.isArray(data.tickets) ? data.tickets as Row[] : [],
      }))
      .catch(() => { if (request === searchId.current) setNote('Search did not finish. Try again.'); });
  };

  const name = profile?.name?.split(' ')[0] || 'Admin';
  const setup = desk?.setupNeeded === true;
  const kpis = setup ? undefined : desk?.kpis;

  return (
    <div className="admin-desk space-y-5 pb-16">
      <header className="admin-intro rounded-[24px] px-6 py-7 sm:px-8">
        <DeskArt />
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-white/80">Admin desk</p>
        <h1 className="font-heading text-4xl tracking-tight">{view === 'home' ? `Welcome, ${name}` : { queues: 'Decision queues', platform: 'Platform settings', pulse: 'Platform activity' }[view]}</h1>
        {desk && <p className="mt-2 max-w-xl text-sm text-white/90">
          {desk?.staffRole === 'super_admin' ? 'Super admin. The whole platform.' : `Admin. Scoped to ${desk?.scope || 'your institution or region'}.`}
        </p>}
        {desk?.identityHidden ? <p className="mt-2 text-sm">Safeguarding names stay hidden unless you are the safeguarding lead.</p> : null}
      </header>

      {view === 'home' && (
        <section aria-label={t('launch.management', "School management")} className="desk-quick grid grid-cols-2 gap-3 xl:grid-cols-4">
          <TileLink href="/dashboard/admin/curriculum" label="Curriculum" hint="Edit units and lessons" category="learning" />
          <TileLink href="/dashboard/admin/courses" label="Courses" hint="Review the catalogue" category="learning" />
          <TileLink href="/dashboard/admin/users" label="People" hint="Accounts and roles" category="people" />
          <TileLink href="/dashboard/admin/institutions" label="Institutions" hint="Schools and approvals" category="people" />
        </section>
      )}
      {view === 'home' ? <SafeLineBanner /> : null}
      {failed ? <div role="alert" className="ps-surface flex flex-wrap items-center justify-between gap-3 p-4">
        {t('launch.deskFailed', "Live data could not be loaded.")} <button type="button" className={buttonClass} onClick={load}>{t('launch.retry', "Retry")}</button>
      </div> : !desk ? <p role="status">{t('launch.loadingDesk', "Loading your desk…")}</p> : null}

      {setup ? (
        <p className="rounded-[18px] bg-card px-4 py-3 text-sm" data-admin-setup="1">{desk?.message}</p>
      ) : null}
      {desk?.comingSoon || note === 'This admin tool is coming soon.' ? (
        <p className="rounded-[18px] bg-card px-4 py-3 text-sm">This admin tool is coming soon.</p>
      ) : null}
      {note ? <p className="text-sm text-primary">{note}</p> : null}

      {view === 'home' ? (
        <>
          <form className="desk-search flex min-w-0 items-center gap-2 rounded-2xl border border-border bg-card p-1.5 ps-3.5" onSubmit={event => { event.preventDefault(); search(); }}>
            <label className="sr-only" htmlFor="desk-search">Search users, institutions, and tickets</label>
            <Search size={18} className="shrink-0 text-muted-foreground" aria-hidden />
            <input id="desk-search" value={query} onChange={event => { searchId.current++; setHits(null); setQuery(event.target.value); }} placeholder="Search users, institutions, tickets" className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
            {query && <button type="button" aria-label="Clear search" className="grid size-9 place-items-center rounded-lg hover:bg-muted" onClick={() => {
              searchId.current++; setQuery(''); setHits(null); document.getElementById('desk-search')?.focus();
            }}><X size={16} /></button>}
            <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-3.5 text-sm font-medium text-primary-foreground disabled:opacity-60" disabled={setup || !desk || !query.trim()}>
              <span className="max-sm:sr-only">Search</span><ArrowRight size={16} className="rtl:rotate-180" />
            </button>
          </form>
          {hits ? <SearchHits hits={hits} reason={reason} onReason={setReason} onAct={act} /> : null}
          <div className="grid items-stretch gap-4 xl:grid-cols-[1.15fr_1fr]">
            <ActionCentreWidget />
            <section aria-label="At a glance" className="desk-metrics grid grid-cols-2 gap-x-3 rounded-2xl border border-border bg-card p-5">
              <div className="col-span-2 mb-4 flex items-center justify-between gap-2">
                <h2 className="font-heading text-lg">Signups</h2>
                <Link className="inline-flex items-center gap-1 text-sm font-semibold text-primary" href="/dashboard/admin/pulse">Insights <ArrowRight size={14} className="rtl:rotate-180" /></Link>
              </div>
              <div>
                <p className="text-3xl font-semibold tracking-tight tabular-nums">{kpis?.signups ?? '—'}</p>
                <p className="mt-1 text-xs text-muted-foreground">Last 30 days</p>
              </div>
              <div className="min-w-0">
                {kpis && desk?.series?.signups?.length ? <>
                  <Suspense fallback={<Skeleton className="h-[74px]" />}>
                    <ActivityChart label="Signups" series={desk.series.signups} />
                  </Suspense>
                  <p className="text-end text-xs text-muted-foreground">Last 7 days</p>
                </> : null}
              </div>
              <dl className="col-span-2 mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div><dt className="text-xs text-muted-foreground">Active users · 7 days</dt><dd className="text-xl font-semibold tabular-nums">{kpis?.active ?? '—'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">SLA breaches</dt><dd className="text-xl font-semibold tabular-nums">{kpis?.slaBreaches ?? '—'}</dd></div>
              </dl>
            </section>
          </div>
          <section aria-label="Top tasks" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <TileLink href="/dashboard/admin/tasks" label="Action Centre" hint="Waiting tasks" category="safety" />
            <TileLink href="/dashboard/admin/queues" label="Open queues" hint="Decisions waiting" category="safety" badge={desk?.counts ? queueTotal(desk.counts) : undefined} />
            <TileLink href="/dashboard/admin/safety-desk" label="Safety Desk" hint="SLA timers" category="safety" badge={desk?.counts?.safety} />
            <TileLink href="/dashboard/admin/emergency" label="Amber" hint="Publish approvals" category="safety" />
          </section>
          {[
            { heading: 'Learning and community', ids: ['books', 'funnels', 'network', 'founders', 'alumni'] },
            { heading: 'Payments and partners', ids: ['payments', 'finance', 'partners'] },
            { heading: 'Reporting and settings', ids: ['progress', 'pulse', 'activity', 'platform'] },
          ].map(group => (
            <section key={group.heading} aria-label={group.heading}>
              <h2 className="mb-3 font-heading text-xl">{group.heading}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {TILES.filter(tile => group.ids.includes(tile.id)).map(tile => (
                  <TileLink key={tile.id} href={tile.href} label={tile.label} hint={tile.hint} category={tile.category} badge={desk?.counts?.[tile.id]} />
                ))}
              </div>
            </section>
          ))}
        </>
      ) : null}

      {desk && !setup && view === 'queues' ? <Queues desk={desk} reason={reason} onReason={setReason} onAct={act} /> : null}
      {desk && !setup && view === 'platform' ? <Platform desk={desk} onAct={act} superAdmin={desk?.staffRole === 'super_admin'} /> : null}
      {desk && !setup && view === 'pulse' ? <Pulse desk={desk} /> : null}
    </div>
  );
}

function queueTotal(counts: Record<string, number> | undefined): number {
  if (!counts) return 0;
  return Object.values(counts).reduce((sum, value) => sum + value, 0);
}

function SearchHits({ hits, reason, onReason, onAct }: {
  hits: { users: Row[]; institutions: Row[]; tickets: Row[] };
  reason: string;
  onReason: (value: string) => void;
  onAct: (body: Record<string, unknown>) => void;
}) {
  return (
    <section className="space-y-3 rounded-[24px] border border-border bg-card p-4">
      <h2 className="font-heading text-xl">Search results</h2>
      <label className="block text-sm font-semibold">
        Reason
        <input value={reason} onChange={event => onReason(event.target.value)} className={`${fieldClass} mt-1`} placeholder="Why this change" />
      </label>
      <HitList title="Users" rows={hits.users} extra={(row) => (
        <span className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} onClick={() => onAct({ action: 'suspend', id: row.id, reason })}>Suspend</button>
          <button type="button" className={buttonClass} onClick={() => onAct({ action: 'set-tier', id: row.id, tier: 2, reason })}>Set tier 2</button>
        </span>
      )} />
      <HitList title="Institutions" rows={hits.institutions} extra={(row) => (
        <button type="button" className={buttonClass} onClick={() => onAct({ action: 'institution-approve', id: row.id, reason })}>Approve</button>
      )} />
      <HitList title="Tickets" rows={hits.tickets} />
    </section>
  );
}

function HitList({ title, rows, extra }: { title: string; rows: Row[]; extra?: (row: Row) => ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-primary">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing matched.</p> : (
        <ul className="divide-y divide-border">
          {rows.map(row => (
            <li key={row.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span>
                <span className="block font-semibold">{row.title}</span>
                <span className="block text-sm text-muted-foreground">{row.detail}</span>
              </span>
              {extra ? extra(row) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Queues({ desk, reason, onReason, onAct }: {
  desk: Snapshot | null;
  reason: string;
  onReason: (value: string) => void;
  onAct: (body: Record<string, unknown>) => void;
}) {
  return (
    <div className="space-y-4">
      <label className="block text-sm font-semibold">
        Reason for the next decision
        <input value={reason} onChange={event => onReason(event.target.value)} className={`${fieldClass} mt-1`} />
      </label>
      {DESK_QUEUES.map(queue => {
        const rows = desk?.queues?.[queue.id] ?? [];
        return (
          <section key={queue.id} id={queue.id} className="rounded-[24px] border border-border bg-card p-4">
            <h2 className="font-heading text-xl">{queue.label}</h2>
            <p className="text-sm text-muted-foreground">{rows.length} waiting</p>
            {rows.length === 0 ? <p className="mt-2 text-sm">Nothing is waiting in this queue.</p> : (
              <ul className="mt-2 divide-y divide-border">
                {rows.map(row => (
                  <li key={row.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      <span className="block font-semibold">{row.title}</span>
                      <span className="block text-sm text-muted-foreground">{row.detail}</span>
                    </span>
                    <QueueAction queue={queue.id} id={row.id} reason={reason} onAct={onAct} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <p className="text-sm">
        <Link href="/dashboard/admin/safety-desk" className="underline">Open the Safety Desk</Link>
        {' · '}
        <Link href="/dashboard/admin/moderation" className="underline">Open moderation</Link>
      </p>
    </div>
  );
}

function QueueAction({ queue, id, reason, onAct }: { queue: string; id: string; reason: string; onAct: (body: Record<string, unknown>) => void }) {
  if (queue === 'community') {
    return (
      <span className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={() => onAct({ action: 'community-review', id, decision: 'approved', reason })}>Approve</button>
        <button type="button" className={buttonClass} onClick={() => onAct({ action: 'community-review', id, decision: 'declined', reason })}>Decline</button>
      </span>
    );
  }
  if (queue === 'merchants') return <button type="button" className={buttonClass} onClick={() => onAct({ action: 'merchant-review', id, status: 'approved', reason })}>Approve merchant</button>;
  if (queue === 'offers') return <button type="button" className={buttonClass} onClick={() => onAct({ action: 'offer-review', id, status: 'live', reason })}>Approve offer</button>;
  if (queue === 'appeals') return <button type="button" className={buttonClass} onClick={() => onAct({ action: 'appeal', id, restore: true, reason })}>Restore</button>;
  if (queue === 'amber') return <button type="button" className={buttonClass} onClick={() => onAct({ action: 'amber-approve', id, reason })}>Add my approval</button>;
  if (queue === 'institutions') return <button type="button" className={buttonClass} onClick={() => onAct({ action: 'institution-approve', id, reason })}>Approve school</button>;
  if (queue === 'verification') return <span className="text-sm text-muted-foreground">Open the account and set the tier with a reason.</span>;
  return <span className="text-sm text-muted-foreground">Read only until a person sends it.</span>;
}

function Platform({ desk, onAct, superAdmin }: { desk: Snapshot | null; onAct: (body: Record<string, unknown>) => void; superAdmin: boolean }) {
  const [flagNote, setFlagNote] = useState('');
  const [broadcast, setBroadcast] = useState({ category: 'general', audience: 'all', body: '', confirmation: '' });
  const [helpline, setHelpline] = useState({ country: '', name: '', number: '', sourceUrl: '' });
  const [rota, setRota] = useState({ weekday: '1', start: '540', end: '1020', primaryUid: '', timezone: desk?.rota?.timezone || 'Asia/Kuala_Lumpur' });
  const [terms, setTerms] = useState({ version: desk?.termsVersion || '2026-10-17', reason: '' });

  return (
    <div className="space-y-4">
      <section className="rounded-[24px] border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Kill switches</h2>
        <ul className="mt-3 grid gap-2">
          {(desk?.flags?.length ? desk.flags : FEATURE_FLAGS.map(id => ({ id, on: DEFAULT_FLAGS[id] }))).map(flag => (
            <li key={flag.id} className="flex items-center justify-between gap-3">
              <span>{FEATURE_FLAG_LABELS[flag.id as FeatureFlag] || flag.id}</span>
              <button type="button" className={buttonClass} disabled={!superAdmin} onClick={() => onAct({ action: 'flag', flag: flag.id, on: !flag.on })}>
                {flag.on ? 'On' : 'Off'}
              </button>
            </li>
          ))}
        </ul>
        {flagNote ? <p className="mt-2 text-sm">{flagNote}</p> : null}
        {!superAdmin ? <p className="mt-2 text-sm">Only a super admin can change a kill switch.</p> : null}
      </section>
      <section className="rounded-[24px] border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Push broadcast</h2>
        <div className="mt-3 grid gap-2">
          <select aria-label="Broadcast category" className={fieldClass} value={broadcast.category} onChange={event => setBroadcast({ ...broadcast, category: event.target.value })}>
            {BROADCAST_CATEGORIES.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
          <input aria-label="Audience" className={fieldClass} value={broadcast.audience} onChange={event => setBroadcast({ ...broadcast, audience: event.target.value })} placeholder="Audience" />
          <textarea aria-label="Broadcast message" className={fieldClass} value={broadcast.body} onChange={event => setBroadcast({ ...broadcast, body: event.target.value })} placeholder="Message" />
          <input aria-label="Type SEND to confirm" className={fieldClass} value={broadcast.confirmation} onChange={event => setBroadcast({ ...broadcast, confirmation: event.target.value })} placeholder="Type SEND" />
          <button type="button" className={buttonClass} onClick={() => onAct({ action: 'broadcast', ...broadcast })}>Queue broadcast</button>
        </div>
      </section>
      <section className="rounded-[24px] border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Helpline countries</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input aria-label="Country code" className={fieldClass} value={helpline.country} onChange={event => setHelpline({ ...helpline, country: event.target.value })} placeholder="MY" />
          <input aria-label="Helpline name" className={fieldClass} value={helpline.name} onChange={event => setHelpline({ ...helpline, name: event.target.value })} placeholder="Name" />
          <input aria-label="Helpline number" className={fieldClass} value={helpline.number} onChange={event => setHelpline({ ...helpline, number: event.target.value })} placeholder="Number" />
          <input aria-label="Source URL" className={fieldClass} value={helpline.sourceUrl} onChange={event => setHelpline({ ...helpline, sourceUrl: event.target.value })} placeholder="https://" />
        </div>
        <button type="button" className={`${buttonClass} mt-3`} onClick={() => onAct({ action: 'helpline', ...helpline })}>Save helpline</button>
        <ul className="mt-3 text-sm">
          {(desk?.helplines ?? []).map(row => <li key={row.id}>{row.country}: {row.name} {row.number}</li>)}
        </ul>
      </section>
      <section className="rounded-[24px] border border-border bg-card p-4">
        <h2 className="font-heading text-xl">On-call rota</h2>
        <p className="text-sm text-muted-foreground">{desk?.rota?.slots ?? 0} slots saved.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input aria-label="Weekday" className={fieldClass} value={rota.weekday} onChange={event => setRota({ ...rota, weekday: event.target.value })} />
          <input aria-label="Timezone" className={fieldClass} value={rota.timezone} onChange={event => setRota({ ...rota, timezone: event.target.value })} />
          <input aria-label="Start minute" className={fieldClass} value={rota.start} onChange={event => setRota({ ...rota, start: event.target.value })} />
          <input aria-label="End minute" className={fieldClass} value={rota.end} onChange={event => setRota({ ...rota, end: event.target.value })} />
          <input aria-label="Primary uid" className={fieldClass} value={rota.primaryUid} onChange={event => setRota({ ...rota, primaryUid: event.target.value })} placeholder="Primary account id" />
        </div>
        <button
          type="button"
          className={`${buttonClass} mt-3`}
          onClick={() => onAct({
            action: 'rota',
            timezone: rota.timezone,
            slots: [{ weekday: Number(rota.weekday), startMinutes: Number(rota.start), endMinutes: Number(rota.end), primaryUid: rota.primaryUid, backupUid: '' }],
          })}
        >
          Save rota slot
        </button>
      </section>
      <section className="rounded-[24px] border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Safety terms</h2>
        <p className="text-sm text-muted-foreground">Version {terms.version}. A note does not rewrite the clauses.</p>
        <input aria-label="Terms reason" className={`${fieldClass} mt-3`} value={terms.reason} onChange={event => setTerms({ ...terms, reason: event.target.value })} placeholder="Why this note" />
        <button type="button" className={`${buttonClass} mt-3`} onClick={() => { setFlagNote(''); onAct({ action: 'terms-note', version: terms.version, reason: terms.reason }); }}>Save terms note</button>
      </section>
      <section className="rounded-[24px] border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Refunds</h2>
        {(desk?.refunds ?? []).length === 0 ? <p className="mt-2 text-sm">No refund requests are in this view.</p> : (
          <ul className="mt-2 text-sm">
            {(desk?.refunds ?? []).map(row => <li key={row.id}>{row.title}: {row.detail}</li>)}
          </ul>
        )}
        <p className="mt-2 text-sm">Family billing stays on the finance desk.</p>
      </section>
    </div>
  );
}

function Pulse({ desk }: { desk: Snapshot | null }) {
  const kpis = desk?.kpis;
  const cards = [
    ['Signups', kpis?.signups ?? 0, desk?.series?.signups],
    ['Active users', kpis?.active ?? 0, undefined],
    ['Revenue', kpis?.revenue ?? 0, undefined],
    ['Alerts', kpis?.alerts ?? 0, desk?.series?.alerts],
    ['Reports', kpis?.reports ?? 0, undefined],
    ['SLA breaches', kpis?.slaBreaches ?? 0, undefined],
  ] as const;
  return (
    <section aria-label="Platform KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(([label, value, series]) => (
        <article key={label} className="rounded-[24px] border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="font-heading text-4xl tabular-nums">{value}</p>
          {series ? <Sparkline series={[...series]} label={label} /> : null}
        </article>
      ))}
    </section>
  );
}
