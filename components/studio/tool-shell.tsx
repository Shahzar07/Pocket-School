'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  ArrowLeft, BookMarked, BookOpen, Bot, Calculator, Calendar, CalendarDays, CalendarRange,
  ClipboardList, FileQuestionMark, FileText, GraduationCap, HelpCircle, Home, Layers, LayoutDashboard, LayoutGrid,
  Library, Menu, MessageSquare, Package, PenLine, Phone, Plus, Search, Sparkles, Store, Upload, User as UserIcon, Users,
} from 'lucide-react';
import { PoketMark } from '@/components/poket-wordmark';
import { AccountMenu } from '@/components/account/account-menu';
import { DashboardSearch } from '@/components/dashboard-search';
import { LanguageSwitcher } from '@/components/language-switcher';
import { NotificationsBell } from '@/components/notifications-bell';
import { SparksChip } from '@/components/sparks-chip';
import { ThemeToggle } from '@/components/theme-toggle';
import { useAccountMode } from '@/hooks/use-account-mode';
import { useAuthSTORE } from '@/hooks/use-auth';
import { homeForMode, MODE_NAMES, type AccountMode } from '@/lib/account-modes';
import { resolveStaffRole } from '@/lib/admin-console';
import { studioCssVars } from '@/lib/studio/shell-theme';
import {
  activeSidebarId,
  sidebarTools,
  type SidebarTool,
  type ToolIconName,
} from '@/lib/studio/tool-inventory';


export const SHELL_LINK = 'flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-[var(--studio-dim)] transition-colors hover:bg-[var(--studio-surface-hover)] hover:text-[var(--studio-text)]';
export const SHELL_ACTIVE = 'flex h-8 w-full items-center gap-2.5 rounded-lg bg-[var(--studio-surface)] px-2.5 text-[13px] font-medium text-[var(--studio-text)] shadow-[0_0_0_1px_var(--studio-border-soft)]';

const TOOL_GLYPH: Record<ToolIconName, typeof Home> = {
  sparkles: Sparkles,
  bot: Bot,
  calculator: Calculator,
  clipboard: ClipboardList,
  pen: PenLine,
  book: BookOpen,
  'book-marked': BookMarked,
  users: Users,
  search: Search,
  calendar: Calendar,
  'calendar-range': CalendarRange,
  graduation: GraduationCap,
  upload: Upload,
  'file-question': FileQuestionMark,
  'file-text': FileText,
  layers: Layers,
  package: Package,
  store: Store,
  'calendar-days': CalendarDays,
  layout: LayoutDashboard,
};

/** Kept for callers. The icon column already marks each row, so no dot is drawn. */
export function StudioDot(_props: { active?: boolean }) {
  return null;
}

export function ToolGlyph({ name }: { name: ToolIconName }) {
  const Icon = TOOL_GLYPH[name];
  return <Icon className="h-4 w-4 shrink-0" aria-hidden />;
}

function StudioShortcuts({ onClose }: { onClose: () => void }) {
  return (
    <>
      <Link href="/dashboard/studio" onClick={onClose} className={SHELL_LINK}>
        <StudioDot />
        <MessageSquare className="h-4 w-4 shrink-0" aria-hidden /> Chats
      </Link>
      <Link href="/dashboard/studio?view=library" onClick={onClose} className={SHELL_LINK}>
        <StudioDot />
        <Library className="h-4 w-4 shrink-0" aria-hidden /> Library
      </Link>
    </>
  );
}

function dashboardHomeHref(role: string | undefined): string {
  if (role === 'teacher') return '/dashboard/teacher';
  if (role === 'parent') return '/dashboard/parent';
  if (role === 'institution_admin') return '/dashboard/institution';
  if (role === 'admin' || role === 'super_admin' || role === 'content_editor') return '/dashboard/admin';
  if (role === 'partner_merchant') return '/dashboard/partner';
  return '/dashboard';
}

function safelineHref(role: string | undefined): string {
  if (role === 'teacher') return '/dashboard/teacher/hotline';
  if (role === 'parent') return '/dashboard/parent/hotline';
  if (role === 'admin' || role === 'super_admin' || role === 'content_editor') return '/dashboard/admin/hotline';
  if (role === 'institution_admin') return '/dashboard/institution/hotline';
  return '/dashboard/student/safety';
}

export function ShellEssentials() {
  const { resolvedTheme } = useTheme();
  const onDark = resolvedTheme !== 'light';
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <div className="flex min-w-0 flex-nowrap items-center justify-end gap-1 overflow-hidden sm:flex-wrap" data-studio-essentials="1">
      {/* A phone has room for one row. The tour, language and currency live in
          the menu and on the dashboard, so they step aside below 640px. */}
      <span className="contents max-sm:hidden"><ThemeToggle onDark={onDark} /></span>
      <span className="contents max-sm:hidden"><LanguageSwitcher tone={onDark ? 'onDark' : 'default'} compact /></span>
      <NotificationsBell tone={onDark ? 'onDark' : 'default'} />
      <SparksChip />
      <button
        type="button"
        aria-label="Search"
        aria-expanded={searchOpen}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--studio-dim)] hover:bg-[var(--studio-surface-hover)] hover:text-[var(--studio-text)]"
        onClick={() => {
          setSearchOpen(true);
          window.setTimeout(() => document.getElementById('dashboard-search')?.focus(), 0);
        }}
      >
        <Search className="h-4 w-4" aria-hidden />
      </button>
      {searchOpen ? (
        <div className="fixed end-3 top-14 z-50 w-[min(22rem,calc(100vw-1.5rem))]">
          <DashboardSearch />
        </div>
      ) : null}
    </div>
  );
}

function ShellAccount({ email }: { email: string }) {
  const router = useRouter();
  const profile = useAuthSTORE(state => state.profile);
  const account = useAccountMode();
  const showModes = account.modes.length > 1 || account.canBecome;
  const roleLabel = account.mode ? MODE_NAMES[account.mode] : (profile?.role ?? 'Student');
  const chooseMode = (next: AccountMode) => {
    account.setMode(next);
    router.push(homeForMode(next));
  };
  return (
    <AccountMenu
      name={profile?.displayName || profile?.name || email || 'User'}
      email={email || profile?.email || ''}
      roleLabel={roleLabel}
      staffHome={Boolean(resolveStaffRole(profile))}
      modes={account.modes}
      activeMode={account.mode}
      onSwitchMode={showModes ? chooseMode : undefined}
      onBecomeInstructor={account.canBecome ? () => router.push('/dashboard/student/become-instructor') : undefined}
    >
      <span className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--studio-surface-hover)]">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--studio-fill)] text-[11px] font-medium text-[var(--studio-text)]">
          {(email || 'U').slice(0, 2).toUpperCase()}
        </span>
        <span className="truncate text-[13px] text-[var(--studio-dim)]">{email}</span>
      </span>
    </AccountMenu>
  );
}

export function ShellSidebar({
  open,
  onClose,
  place,
  email,
  newLabel,
  onNew,
  beforeTools,
  afterTools,
  recents,
  suppressActive = false,
  modeControl,
}: {
  open: boolean;
  onClose: () => void;
  place: 'dashboard' | 'public';
  email?: string;
  newLabel: string;
  onNew: () => void;
  beforeTools?: ReactNode;
  afterTools?: ReactNode;
  recents?: ReactNode;
  suppressActive?: boolean;
  modeControl?: (tool: SidebarTool) => ReactNode;
}) {
  const pathname = usePathname() ?? '';
  const profile = useAuthSTORE(state => state.profile);
  const tools = sidebarTools(profile, place);
  const active = suppressActive ? null : activeSidebarId(pathname, tools);
  const home = dashboardHomeHref(profile?.role);
  const primary = tools.filter(tool => tool.placement === 'primary');
  const list = tools.filter(tool => tool.placement !== 'primary');
  const childTools = (id: string) => list.filter(tool => tool.parentId === id);
  const roots = list.filter(tool => !tool.parentId || !list.some(item => item.id === tool.parentId));
  const renderTool = (tool: SidebarTool, nested = false) => {
    if (tool.mode && modeControl) return <div key={tool.id}>{modeControl(tool)}</div>;
    const current = active === tool.id;
    const className = `${current ? SHELL_ACTIVE : SHELL_LINK}${nested ? ' ps-9' : ''}`;
    return (
      <div key={tool.id}>
        <Link
          href={tool.href}
          onClick={onClose}
          aria-current={current ? 'page' : undefined}
          data-studio-entry={tool.entry}
          data-studio-placement={tool.placement}
          data-studio-subitem={nested ? tool.id : undefined}
          className={className}
        >
          {tool.placement === 'primary' ? <StudioDot active={current} /> : null}
          <ToolGlyph name={tool.icon} />
          <span className="min-w-0 truncate">{tool.label}</span>
        </Link>
        {childTools(tool.id).map(child => renderTool(child, true))}
      </div>
    );
  };
  return (
    <aside
      aria-label="ET AI Studio"
      data-studio-sidebar="1"
      className={`${open ? 'flex' : 'hidden'} absolute inset-y-0 start-0 z-40 h-full min-h-0 w-[min(264px,86vw)] shrink-0 flex-col overflow-hidden border-e border-[var(--studio-border-soft)] bg-[var(--studio-sidebar)] shadow-xl lg:static lg:flex lg:shadow-none`}
    >
      <div className="flex h-14 shrink-0 items-center px-4">
        <Link href={place === 'dashboard' ? '/dashboard/studio/tools' : '/'} className="flex items-center gap-2 rounded-md" onClick={onClose}>
          <PoketMark className="h-6 w-6 text-[var(--studio-text)]" />
          <span className="text-[14px] font-semibold text-[var(--studio-text)]">AI Studio</span>
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <nav className="space-y-0.5" aria-label="AI Studio">
          <button type="button" onClick={onNew} className="mb-2 flex h-8 w-full items-center gap-2.5 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 text-[13px] font-medium text-[var(--studio-text)] transition-colors hover:bg-[var(--studio-surface-hover)]">
            <Plus className="h-4 w-4 shrink-0" aria-hidden /> {newLabel}
          </button>
          {place === 'dashboard' ? (
            <Link href="/dashboard/studio/tools" onClick={onClose} aria-current={pathname === '/dashboard/studio/tools' ? 'page' : undefined} className={pathname === '/dashboard/studio/tools' ? SHELL_ACTIVE : SHELL_LINK} data-studio-all-tools="1">
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden /> All tools
            </Link>
          ) : null}
          {beforeTools ?? <StudioShortcuts onClose={onClose} />}
          <div data-studio-primary="1" className="space-y-0.5">{primary.map(tool => renderTool(tool))}</div>
          <p className="px-2.5 pb-1 pt-5 text-[12px] font-medium text-[var(--studio-faint)]">Recents</p>
          <div className="space-y-0.5">{recents}</div>
          <p className="px-2.5 pb-1 pt-5 text-[12px] font-medium text-[var(--studio-faint)]">Tools</p>
          <div data-studio-tools="list" className="space-y-0.5">
            {roots.map(tool => renderTool(tool))}
            {afterTools}
          </div>
        </nav>
      </div>
      <div className="shrink-0 space-y-0.5 border-t border-[var(--studio-border-soft)] p-2">
        <Link href={place === 'dashboard' ? home : '/'} className={SHELL_LINK} data-studio-back="1">
          <ArrowLeft className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden /> {place === 'dashboard' ? 'Back to dashboard' : 'Back to Poket School'}
        </Link>
        <Link href={safelineHref(profile?.role)} className={SHELL_LINK}>
          <Phone className="h-4 w-4 shrink-0" aria-hidden /> Poket SafeLine
        </Link>
        <Link href="/dashboard/helpdesk" className={SHELL_LINK}>
          <HelpCircle className="h-4 w-4 shrink-0" aria-hidden /> Help Center
        </Link>
        <div className="pt-1">
          {email ? <ShellAccount email={email} /> : (
            <Link href="/login" className={SHELL_LINK}>
              <UserIcon className="h-4 w-4 shrink-0" /> Sign in to save
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}

function useShellOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return { open, setOpen };
}

export function shellLight(resolvedTheme: string | undefined): boolean {
  return resolvedTheme === 'light';
}

function ShellFrame({
  children,
  fill,
  place,
  email,
  newLabel,
  onNew,
  beforeTools,
  afterTools,
  recents,
  modeControl,
}: {
  children: ReactNode;
  fill: 'viewport' | 'parent';
  place: 'dashboard' | 'public';
  email?: string;
  newLabel: string;
  onNew: () => void;
  beforeTools?: ReactNode;
  afterTools?: ReactNode;
  recents?: ReactNode;
  modeControl?: (tool: SidebarTool) => ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const [light, setLight] = useState(false);
  useEffect(() => {
    if (resolvedTheme === 'light' || resolvedTheme === 'dark') {
      setLight(shellLight(resolvedTheme));
      return;
    }
    setLight(document.documentElement.classList.contains('light'));
  }, [resolvedTheme]);
  const { open, setOpen } = useShellOpen();
  const frame = fill === 'viewport' ? 'fixed inset-0 z-[80] h-dvh' : 'h-full min-h-0 w-full';
  return (
    <div
      className={`relative flex overflow-hidden bg-[var(--studio-bg)] text-[var(--studio-text)] ${frame}`}
      style={studioCssVars(light)}
      data-studio-layout={light ? 'light' : 'dark'}
      data-studio-theme={light ? 'light' : 'dark'}
      data-tool-shell="1"
    >
      <ShellSidebar
        open={open}
        onClose={() => setOpen(false)}
        place={place}
        email={email}
        newLabel={newLabel}
        onNew={onNew}
        beforeTools={beforeTools}
        afterTools={afterTools}
        recents={recents}
        modeControl={modeControl}
      />
      {open ? <button type="button" className="fixed inset-0 z-30 bg-black/50 lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)} /> : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-[var(--studio-border-soft)] px-2 sm:px-3">
          <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-[var(--studio-dim)] hover:bg-[var(--studio-surface-hover)] lg:hidden" aria-label="Open ET AI menu" aria-expanded={open} onClick={() => setOpen(true)}>
            <Menu className="h-4 w-4" />
          </button>
          <div className="ms-auto min-w-0">
            <ShellEssentials />
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ToolShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const userEmail = useAuthSTORE(state => state.user?.email);
  const profile = useAuthSTORE(state => state.profile);
  const book = pathname.startsWith('/reads/studio') || pathname.startsWith('/dashboard/admin/books');
  const onNew = () => {
    if (book) {
      document.querySelector<HTMLButtonElement>('[data-new-book="1"]')?.click();
      return;
    }
    const session = document.querySelector<HTMLButtonElement>('[aria-label="New session"]');
    if (session && pathname.includes('/teachers/')) {
      session.click();
      return;
    }
    router.push('/dashboard/studio');
  };
  return (
    <ShellFrame
      fill="parent"
      place="dashboard"
      email={userEmail || profile?.email || undefined}
      newLabel={book ? 'New book' : 'New chat'}
      onNew={onNew}
    >
      {children}
    </ShellFrame>
  );
}

/** Public tool pages sit outside the dashboard layout. */
export function PublicToolShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const userEmail = useAuthSTORE(state => state.user?.email);
  const book = pathname.startsWith('/reads/studio');
  return (
    <ShellFrame
      fill="viewport"
      place="public"
      email={userEmail || undefined}
      newLabel={book ? 'New book' : 'New chat'}
      onNew={() => {
        if (book) {
          document.querySelector<HTMLButtonElement>('[data-new-book="1"]')?.click();
          return;
        }
        router.push('/dashboard/studio');
      }}
    >
      {children}
    </ShellFrame>
  );
}
