'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Plus } from 'lucide-react';
import { roleHome, type DashRole } from '@/lib/dashboard/home';
import { Selection } from '@/components/motion/selection';
import { CategoryIcon } from '@/components/dashboard/icons';

export type ShellRole = 'student' | 'teacher' | 'parent' | 'admin' | 'institution_admin' | 'partner_merchant';

function dashRole(role: Exclude<ShellRole, 'partner_merchant'>): DashRole {
  if (role === 'institution_admin') return 'institution';
  return role;
}

export function MobileNav({ role, onMore }: { role: ShellRole; onMore: () => void }) {
  const path = usePathname();
  if (role === 'partner_merchant') {
    return (
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-xl lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="grid grid-cols-5">
          <li>
            <Link href="/dashboard/partner" aria-current={path === '/dashboard/partner' ? 'page' : undefined} className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground">
              <CategoryIcon category="payments" className="h-6 w-6" />
              Portal
            </Link>
          </li>
          <li>
            <Link href="/dashboard/card" aria-current={path === '/dashboard/card' ? 'page' : undefined} className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground">
              <CategoryIcon category="settings" className="h-6 w-6" />
              Card
            </Link>
          </li>
          <li>
            <Link href="/partner" aria-current={path === '/partner' ? 'page' : undefined} className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground">
              <CategoryIcon category="people" className="h-6 w-6" />
              Setup
            </Link>
          </li>
          <li>
            <Link href="/dashboard/profile" aria-current={path === '/dashboard/profile' ? 'page' : undefined} className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground">
              <CategoryIcon category="settings" className="h-6 w-6" />
              Profile
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={onMore}
              className="flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
              More
            </button>
          </li>
        </ul>
      </nav>
    );
  }
  const home = roleHome(dashRole(role));
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="grid grid-cols-5">
        {home.tabs.map(tab => (
          <li key={tab.id}>
            <Link
              href={tab.href}
              aria-current={path === tab.href || (tab.id !== 'home' && path.startsWith(tab.href + '/')) ? 'page' : undefined}
              className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground"
            >
              {(path === tab.href || (tab.id !== 'home' && path.startsWith(tab.href + '/'))) &&
                <Selection id="portal-mobile-nav" line />}
              <CategoryIcon category={tab.category} className="h-6 w-6" />
              {tab.label}
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={onMore}
            className="flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-foreground"
          >
            <Menu className="h-6 w-6" aria-hidden="true" />
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

export function DashFab({ role }: { role: ShellRole }) {
  const home = role === 'partner_merchant'
    ? { fab: { href: '/dashboard/partner', label: 'Offers' } }
    : roleHome(dashRole(role));
  return (
    <Link
      href={home.fab.href}
      className="fixed start-4 z-40 inline-flex h-12 min-h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-[var(--shadow-card)] lg:hidden"
      style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
    >
      <Plus className="h-6 w-6" aria-hidden="true" />
      {home.fab.label}
    </Link>
  );
}
