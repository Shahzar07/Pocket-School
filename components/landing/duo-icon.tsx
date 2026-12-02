import type { LucideIcon } from 'lucide-react';

/** One icon box. 32px, 16px line, the muted text colour. */
export function DuoIcon({ icon: Icon, label }: { icon: LucideIcon; label?: string }) {
  const named = Boolean(label);
  return (
    <span
      role={named ? 'img' : undefined}
      aria-hidden={named ? undefined : true}
      aria-label={label}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground dark:bg-card"
    >
      <Icon size={16} strokeWidth={1.5} />
    </span>
  );
}
