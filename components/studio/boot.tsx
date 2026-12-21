import { WorkStatus } from '@/components/motion/work-status';
import { Skeleton } from '@/components/ui/skeleton';

/** Shown while one studio tool's own bundle is still loading. */
export function ToolLoading({ label, tall = false }: { label: string; tall?: boolean }) {
  return (
    <div role="status" aria-label={label}>
      <Skeleton className={tall ? 'h-64' : 'h-40'} />
    </div>
  );
}

/** Shown while the ET AI Studio bundle is still loading. */
export function StudioBoot() {
  return (
    <div className="grid h-full min-h-[50vh] place-items-center bg-background px-6">
      <WorkStatus label="Opening ET AI Studio…" />
    </div>
  );
}
