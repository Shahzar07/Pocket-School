'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  applyTileOrder,
  greetingFor,
  moveTile,
  roleHome,
  type DashRole,
} from '@/lib/dashboard/home';
import type { PreviewAlert, PreviewBadge, PreviewChild, PreviewRow, PreviewStat } from '@/lib/dashboard/preview';
import { AlertCard, BadgeArt, DashSkeleton, ListCard, StatCard } from './cards';
import { CategoryIcon } from './icons';

export function HomeView({
  role,
  name,
  hour = 9,
  stats,
  alerts,
  rows,
  listTitle,
  children = [],
  badges = [],
  tileOrder,
  onTileOrder,
  loading = false,
  arranging = false,
  onArrange,
}: {
  role: DashRole;
  name: string;
  hour?: number;
  stats: PreviewStat[];
  alerts: PreviewAlert[];
  rows: PreviewRow[];
  listTitle: string;
  children?: PreviewChild[];
  badges?: PreviewBadge[];
  showMap?: boolean;
  tileOrder?: string[];
  onTileOrder?: (order: string[]) => void;
  loading?: boolean;
  showCoach?: boolean;
  onDismissCoach?: () => void;
  arranging?: boolean;
  onArrange?: (next: boolean) => void;
}) {
  const home = roleHome(role);
  const tiles = applyTileOrder(home.tiles, tileOrder ?? home.tiles.map(tile => tile.id));
  const [childId, setChildId] = useState(children[0]?.id ?? '');
  const selected = children.find(child => child.id === childId) ?? children[0];

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading your home">
        <DashSkeleton className="h-16" />
        <div className="grid gap-3 sm:grid-cols-3">
          <DashSkeleton className="h-24" />
          <DashSkeleton className="h-24" />
          <DashSkeleton className="h-24" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <DashSkeleton className="h-32" />
          <DashSkeleton className="h-32" />
          <DashSkeleton className="h-32" />
          <DashSkeleton className="h-32" />
        </div>
      </div>
    );
  }

  return (
    <div className="dash-kit space-y-6" data-dashboard-home={role}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-[13px] text-muted-foreground">{greetingFor(hour)}</p>
          <h1 className="font-heading text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[28px]">{name}</h1>
          <p className="mt-1.5 max-w-xl text-[14px] text-muted-foreground">{home.blurb}</p>
        </div>
        {children.length > 0 ? (
          <div className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-muted p-0.5" role="tablist" aria-label="Your children">
            {children.map(child => {
              const active = child.id === selected?.id;
              return (
                <button
                  key={child.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setChildId(child.id)}
                  className={`h-8 shrink-0 rounded-md px-3 text-[13px] transition-colors ${active ? 'bg-card font-medium text-foreground shadow-[0_0_0_1px_var(--border)]' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {child.name}
                  <span className="ms-1.5 text-[12px] text-muted-foreground">{child.level}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </header>

      {/* The first three jobs, once. */}
      <nav aria-label="Start here" className="grid gap-3 sm:grid-cols-3">
        {home.tasks.map(task => (
          <Link key={task.id} href={task.href} className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-card">
              <CategoryIcon category={task.category} className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium text-foreground">{task.label}</span>
              {task.hint ? <span className="block truncate text-[12px] text-muted-foreground">{task.hint}</span> : null}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        ))}
      </nav>

      {stats.length > 0 ? (
        <section aria-label="At a glance" className="grid gap-4 sm:grid-cols-3">
          {stats.map(stat => (
            <StatCard key={stat.id} label={stat.label} value={stat.value} hint={stat.hint} series={stat.series} ring={stat.ring} />
          ))}
        </section>
      ) : null}

      {alerts.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {alerts.map(alert => <AlertCard key={alert.id} tone={alert.tone} title={alert.title} detail={alert.detail} />)}
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <ListCard title={listTitle} rows={rows} />
        <div className="space-y-4">
          {badges.length > 0 ? (
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="text-[14px] font-semibold text-foreground">Recognition</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">Shown to you, and to your school once earned. Never used to rank people.</p>
              <div className="mt-3 grid gap-2">
                {badges.map(badge => <BadgeArt key={badge.id} label={badge.label} earned={badge.earned} />)}
              </div>
            </section>
          ) : null}
          <section aria-label="Shortcuts" className="rounded-xl border border-border bg-card p-2">
            <div className="flex items-center justify-between px-3 pb-1 pt-2">
              <h2 className="text-[14px] font-semibold text-foreground">Shortcuts</h2>
              {onArrange ? (
                <button type="button" onClick={() => onArrange(!arranging)} className="text-[13px] font-medium text-primary hover:underline">
                  {arranging ? 'Done' : 'Arrange'}
                </button>
              ) : null}
            </div>
            <ul>
              {tiles.map((tile, index) => (
                <li key={tile.id} className="flex items-center gap-1">
                  <Link href={tile.href} className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 text-[13px] text-foreground transition-colors hover:bg-muted">
                    <CategoryIcon category={tile.category} className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{tile.label}</span>
                  </Link>
                  {arranging && onTileOrder ? (
                    <span className="flex shrink-0 gap-1 pe-1">
                      <button type="button" aria-label={`Move ${tile.label} up`} className="h-7 rounded-md border border-border px-2 text-[12px] disabled:opacity-40" disabled={index === 0}
                        onClick={() => onTileOrder(moveTile(tiles.map(item => item.id), tile.id, -1))}>Up</button>
                      <button type="button" aria-label={`Move ${tile.label} down`} className="h-7 rounded-md border border-border px-2 text-[12px] disabled:opacity-40" disabled={index === tiles.length - 1}
                        onClick={() => onTileOrder(moveTile(tiles.map(item => item.id), tile.id, 1))}>Down</button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          {selected ? (
            <p className="px-1 text-[13px] text-muted-foreground">
              Showing {selected.name} · {selected.level}.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
