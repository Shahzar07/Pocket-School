'use client';

import { CheckCircle2, ArrowRight } from 'lucide-react';
import { SkeletonText } from '@/components/ui/skeleton';
import Link from 'next/link';
import { countdown, countByType } from '@/lib/admin/tasks';
import { useAdminTasks } from './use-admin-tasks';

export function ActionCentreWidget() {
  const { tasks, loading, note } = useAdminTasks();
  const now = Date.now();
  const top = tasks.slice(0, 3);
  const counts = countByType(tasks);
  return (
    <section aria-label="Action Centre" className="rounded-2xl border border-border bg-card p-5" data-admin-task-widget="1">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-heading text-lg text-foreground">Action Centre</h2>
        <Link href="/dashboard/admin/tasks" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Open <ArrowRight className="rtl:rotate-180" size={14} /></Link>
      </div>
      {counts.length > 0 ? (
        <ul className="mb-3 flex flex-wrap gap-2" data-task-counts="1">
          {counts.map(row => (
            <li key={row.type} className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground">
              {row.type.replace(/_/g, ' ')} {row.total}
              {row.urgent > 0 ? <span className="text-primary dark:text-foreground"> · {row.urgent} urgent</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {loading ? <div role="status"><span className="sr-only">Loading tasks…</span><SkeletonText className="py-4" /></div> : null}
      {note && <p role="status" className="text-sm text-muted-foreground">{note}</p>}
      {!note && !loading && top.length === 0 ? <p className="flex min-h-36 flex-col items-center justify-center gap-3 text-sm text-muted-foreground"><CheckCircle2 size={32} strokeWidth={1.6} className="text-success" aria-hidden />Nothing is waiting.</p> : null}
      <ul className="space-y-2">
        {top.map(task => {
          const clock = countdown(task.dueAt, now);
          return (
            <li key={task.id}>
              <Link href={`/dashboard/admin/tasks?task=${encodeURIComponent(task.id)}`} className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-muted">
                <span>
                  <span className="block text-sm font-semibold text-foreground">{task.title}</span>
                  <span className="text-xs text-primary">{task.slaTier}</span>
                </span>
                <span className={`text-sm font-semibold ${clock.overdue ? 'text-primary' : 'text-foreground'}`}>
                  {clock.overdue ? clock.label : `${clock.label} left`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
