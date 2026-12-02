'use client';

import Link from 'next/link';
import { flowCopy } from '@/lib/flow/copy';
import { useDockHeight } from '@/components/shell/dock-height';

export function FlowNav({
  backHref,
  nextHref,
  onBack,
  onNext,
  backDisabled = false,
  nextDisabled = false,
  backLabel = flowCopy.back,
  nextLabel = flowCopy.next,
  aboveActions = false,
}: {
  backHref?: string;
  nextHref?: string;
  onBack?: () => void;
  onNext?: () => void;
  backDisabled?: boolean;
  nextDisabled?: boolean;
  backLabel?: string;
  nextLabel?: string;
  /** On a phone, sit in a fixed row above the lesson action bar. */
  aboveActions?: boolean;
}) {
  const dockRef = useDockHeight('quiz');
  const backClass = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40';
  const nextClass = 'inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-40';
  const showBackLink = Boolean(backHref) && !backDisabled;
  const showNextLink = Boolean(nextHref) && !nextDisabled;
  const place = aboveActions
    ? 'max-lg:fixed max-lg:inset-x-0 max-lg:z-[31] max-lg:bg-card max-lg:px-3 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom)+var(--ps-lesson-dock,0px))] lg:sticky lg:bottom-0 lg:z-30'
    : 'sticky bottom-0 z-30';
  return (
    <div ref={aboveActions ? dockRef : undefined} data-flow-nav className={`mt-auto flex w-full max-w-full flex-wrap items-center justify-between gap-3 border-t border-border bg-[var(--studio-bg,var(--background))] px-1 py-3 ${place}`}>
      {showBackLink ? (
        <Link href={backHref!} className={backClass} aria-label={backLabel} onClick={onBack}>← {backLabel}</Link>
      ) : (
        <button type="button" className={backClass} disabled={backDisabled || !onBack} aria-label={backLabel} onClick={onBack}>← {backLabel}</button>
      )}
      {showNextLink ? (
        <Link href={nextHref!} className={nextClass} aria-label={nextLabel} onClick={onNext}>{nextLabel} →</Link>
      ) : (
        <button type="button" className={nextClass} disabled={nextDisabled || !onNext} aria-label={nextLabel} onClick={onNext}>{nextLabel} →</button>
      )}
    </div>
  );
}
