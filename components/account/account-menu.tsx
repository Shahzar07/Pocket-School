'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { LogOut, Moon, Sun, UserCircle } from 'lucide-react';
import { useTheme } from 'next-themes';
import { CurrencySwitcher } from '@/components/currency-switcher';
import { auth } from '@/lib/firebase';
import { reportActivity } from '@/lib/audit/report';
import { useAuthSTORE } from '@/hooks/use-auth';
import { clearViewAs } from '@/components/admin-session';
import { ModeSwitch } from '@/components/account/mode-switch';
import type { AccountMode } from '@/lib/account-modes';
import { menuPosition } from '@/lib/ui/menu-position';
import { CloseControl, useLayerDismiss } from '@/components/ui/close-control';

export function AccountMenu({
  name,
  email,
  roleLabel,
  staffHome,
  modes,
  activeMode,
  onSwitchMode,
  onBecomeInstructor,
  children,
}: {
  name: string;
  email: string;
  roleLabel: string;
  staffHome?: boolean;
  modes?: readonly AccountMode[];
  activeMode?: AccountMode | null;
  onSwitchMode?: (mode: AccountMode) => void;
  onBecomeInstructor?: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ left: 12, top: 12 });
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useLayerDismiss(open, () => setOpen(false), false, panelRef);

  const place = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setBox(menuPosition(
      { left: rect.left, top: rect.top, bottom: rect.bottom },
      { width: window.innerWidth, height: window.innerHeight },
    ));
  };

  useEffect(() => {
    if (!open) return;
    place();
    const close = (event: MouseEvent) => {
      const node = event.target as Node;
      if (ref.current?.contains(node) || panelRef.current?.contains(node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  const goSettings = () => {
    setOpen(false);
    router.push('/dashboard/profile');
  };

  const leave = () => {
    clearViewAs();
    const uid = useAuthSTORE.getState().user?.uid || '';
    void reportActivity({ action: 'auth.logout', targetType: 'session', targetId: uid }).finally(() => {
      void signOut(auth).then(() => {
        useAuthSTORE.getState().setUser(null);
        router.push(staffHome ? '/admin/login' : '/login');
      });
    });
  };

  return (
    <div ref={ref} className="relative" data-account-menu>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen(value => !value)}
        className="w-full border-0 bg-transparent p-0 text-left"
      >
        {children}
      </button>
      {open && typeof document !== 'undefined' ? createPortal(
        <div
          ref={panelRef}
          role="menu"
          data-account-menu-panel
          style={{ position: 'fixed', left: box.left, top: box.top, zIndex: 80 }}
          className="relative w-64 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_rgba(21,23,27,0.08)]"
        >
          <CloseControl onClose={() => setOpen(false)} className="absolute top-1 right-1" />
          <div className="px-2.5 pb-2 pt-2 pe-10">
            <p className="truncate text-[13px] font-medium">{name}</p>
            <p className="truncate text-[12px] text-muted-foreground">{email}</p>
          </div>
          <div className="my-1 h-px bg-border" aria-hidden />
          {onSwitchMode && (
            <>
              <p className="px-2.5 pb-1 pt-1.5 text-[12px] text-muted-foreground">{roleLabel}</p>
              <ModeSwitch
                layout="menu"
                modes={modes ?? []}
                active={activeMode ?? null}
                onSwitch={mode => { setOpen(false); onSwitchMode(mode); }}
                onBecomeInstructor={onBecomeInstructor ? () => { setOpen(false); onBecomeInstructor(); } : undefined}
              />
              <div className="my-1 h-px bg-border" aria-hidden />
            </>
          )}
          {!onSwitchMode ? <p className="px-2.5 pb-1 text-[12px] text-muted-foreground">{roleLabel}</p> : null}
          <button
            type="button"
            role="menuitem"
            className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] hover:bg-muted"
            onClick={goSettings}
          >
            <UserCircle className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Profile and settings
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] hover:bg-muted"
            onClick={() => setTheme(dark ? 'light' : 'dark')}
          >
            {dark ? <Sun className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> : <Moon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />}
            {dark ? 'Light appearance' : 'Dark appearance'}
          </button>
          <div className="flex h-9 items-center justify-between gap-2 px-2.5 text-[13px]">
            <span>Currency</span>
            <CurrencySwitcher />
          </div>
          <div className="my-1 h-px bg-border" aria-hidden />
          <button
            type="button"
            role="menuitem"
            className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] hover:bg-muted"
            onClick={leave}
          >
            <LogOut className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Sign out
          </button>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
