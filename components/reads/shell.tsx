'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useReadsT } from '@/lib/reads/i18n';
import { ProfileSwitch, useShelfProfile } from '@/components/shelf/profile-bar';
import { ACCOUNT_MODES, readAccountMode, writeAccountMode, type AccountMode } from '@/lib/platform/roles';
import type { ReadsKey } from '@/lib/reads/messages';
import { PoketWordmark } from '@/components/poket-wordmark';
import './shelf-hero.css';
import { useAuthSTORE } from '@/hooks/use-auth';

const MODE_KEYS: Record<AccountMode, ReadsKey> = {
  student: 'reads.mode.student',
  parent: 'reads.mode.parent',
  teacher: 'reads.mode.teacher',
  admin: 'reads.mode.admin',
};

const LINKS = [
  { href: '/reads', key: 'reads.nav.home' as const },
  { href: '/reads/offer', key: 'reads.nav.subscribe' as const },
  { href: '/reads/library', key: 'reads.nav.library' as const },
  { href: '/reads/leaderboard', key: 'reads.nav.board' as const },
  { href: '/reads/studio', key: 'reads.nav.studio' as const },
  { href: '/courses', key: 'reads.nav.courses' as const },
];

export function ReadsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useReadsT();
  const user = useAuthSTORE(state => state.user);
  const { profile, choose } = useShelfProfile();
  const [mode, setMode] = useState<AccountMode>('student');
  const reading = pathname.startsWith('/reads/read/');

  useEffect(() => { setMode(readAccountMode()); }, []);
  const isActive = (href: string) => (href === '/reads' ? pathname === '/reads' : pathname.startsWith(href));
  if (reading) return <>{children}</>;

  return (
    <div className="reads-shell min-h-screen bg-background text-foreground">
      <header className="relative z-20 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-4 sm:px-6">
          <Link href={user ? '/dashboard' : '/'} className="flex shrink-0 items-center rounded-lg text-foreground" aria-label="Poket">
            <PoketWordmark className="!h-auto !w-[72px] sm:!w-[96px]" />
          </Link>
          <span className="sm:mx-2 h-5 w-px rotate-12 bg-border" aria-hidden />
          <Link href="/reads" className="shrink-0 sm:mr-3 text-[13px] sm:text-[15px] font-medium text-foreground">
            {t('reads.brand')}
          </Link>
          <nav className="hidden items-center gap-0.5 lg:flex" aria-label={t('reads.brand')}>
            {LINKS.map(link => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`inline-flex h-8 items-center rounded-lg px-3 text-[14px] font-medium transition-colors ${active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'}`}
                  aria-current={active ? 'page' : undefined}
                >
                  {t(link.key)}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <select
              aria-label={t('reads.mode.label')}
              title={t('reads.mode.label')}
              value={mode}
              onChange={event => {
                const next = event.target.value as AccountMode;
                setMode(next);
                writeAccountMode(next);
              }}
              className="hidden h-8 rounded-lg border border-border bg-background px-2 text-[13px] font-medium text-foreground xl:block"
            >
              {ACCOUNT_MODES.map(item => (
                <option key={item} value={item}>{t(MODE_KEYS[item])}</option>
              ))}
            </select>
            <ProfileSwitch profile={profile} onChoose={choose} label={t('reads.profile.switch')} />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 lg:hidden [scrollbar-width:none]" aria-label={t('reads.brand')}>
          {LINKS.map(link => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex h-8 shrink-0 items-center rounded-lg px-3 text-[13px] font-medium ${active ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}
              >
                {t(link.key)}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className={pathname === '/reads' ? '' : 'mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8'}>{children}</main>
    </div>
  );
}
