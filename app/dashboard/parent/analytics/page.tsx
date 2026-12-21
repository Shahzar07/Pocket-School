'use client';

import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuthSTORE } from '@/hooks/use-auth';
import { getChildrenProfiles } from '@/lib/db';
import { authedFetch } from '@/lib/api-client';
import { DashHeader, DashPage } from '@/components/dash-ui';
import { AnalyticsBoard, ExportBar, snapshotKpis } from '@/components/insights/boards';
import { DocumentDelivery } from '@/components/document-delivery';
import { textDocument } from '@/lib/documents/packet';
import { metricById } from '@/lib/insights/metrics';
import { LearningCharts } from '@/components/insights/learning-charts';
import { createSuggestion } from '@/lib/insights/client';
import { toast } from 'sonner';
import { readSnapshot } from '@/lib/insights/client';
import type { AnalyticsSnapshot } from '@/lib/insights/aggregate';
import { Button } from '@/components/ui/button';

export default function ParentAnalyticsPage() {
  const { t } = useTranslation();
  const { user, profile } = useAuthSTORE();
  const [children, setChildren] = useState<{ id: string; name: string }[]>([]);
  const [childId, setChildId] = useState('');
  const [result, setResult] = useState<{ id: string; data: AnalyticsSnapshot | null }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const request = useRef(0);
  const snapshot = result?.id === childId ? result.data : null;

  useEffect(() => {
    let current = true;
    setBusy(true);
    setError('');
    setChildren([]);
    setChildId('');
    if (!user) return;
    getChildrenProfiles(user.uid).then(rows => {
      if (!current) return;
      const list = rows.map(row => ({ id: row.id, name: row.data.name || 'Student' }));
      setChildren(list);
      setChildId(list[0]?.id ?? '');
      if (!list.length) setBusy(false);
    }).catch(() => {
      if (current) { setBusy(false); setError('Linked children could not be loaded.'); }
    });
    return () => { current = false; };
  }, [user, retry]);

  const load = async (id: string, refresh: boolean) => {
    const token = ++request.current;
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const data = refresh
        ? (await authedFetch('/api/insights/refresh-snapshot', { method: 'POST', body: JSON.stringify({ studentId: id }) })).snapshot
        : await readSnapshot(id);
      if (token === request.current) setResult({ id, data: (data as AnalyticsSnapshot) ?? null });
    } catch {
      if (token === request.current) setError('Insights could not be loaded.');
    } finally {
      if (token === request.current) setBusy(false);
    }
  };

  useEffect(() => {
    if (childId) void load(childId, false);
    return () => { request.current++; };
  }, [childId]);

  const name = useMemo(() => children.find(c => c.id === childId)?.name, [children, childId]);

  return (
    <DashPage>
      <DashHeader
        eyebrow="Your child"
        title="Insights for"
        accent={name}
        description="The same totals your child sees: study, quizzes, mastery, goals, and Sparks."
        actions={<Button variant="outline" disabled={!childId || busy} onClick={() => void load(childId, true)}>Refresh</Button>}
      />
      {snapshot && (
        <DocumentDelivery key={childId}
          documents={[textDocument({
            id: `analytics-${childId}`,
            title: `Analytics · ${name || 'Child'}`,
            holderEmail: user?.email ?? undefined,
            studentId: childId,
            lines: snapshot
              ? Object.entries(snapshot.metrics).map(([id, value]) => `${metricById(id)?.label ?? id}: ${value ?? '—'}`)
              : ['No saved totals yet.'],
          })]}
          studentIds={[childId]}
        />
      )}
      <div className="flex gap-2">
        {children.map(child => (
          <Button key={child.id} variant={child.id === childId ? 'default' : 'outline'} aria-pressed={child.id === childId} onClick={() => setChildId(child.id)}>{child.name}</Button>
        ))}
      </div>
      {error ? <p role="alert">{error} <Button onClick={() => setRetry(n => n + 1)}>{t('launch.retry', "Retry")}</Button></p>
        : busy ? <p role="status">{t('launch.loadingInsights', "Loading insights…")}</p>
        : !childId ? <p>{t('launch.linkChild', "Link a child to see their progress.")}</p>
        : snapshot ? (
        <>
          <ExportBar kpis={snapshotKpis(snapshot)} />
          <LearningCharts
            snapshot={snapshot}
            onMakeGoal={async (title) => {
              if (!user || !childId) return;
              await createSuggestion({ studentId: childId, parentId: user.uid, title, parentName: profile?.name });
              toast.success('Suggested. Your child can accept it as a goal.');
            }}
          />
          <AnalyticsBoard snapshot={snapshot} />
        </>
      ) : <p className="text-sm text-muted-foreground">No saved totals yet. Refresh, or wait for the nightly job after a day with goals.</p>}
    </DashPage>
  );
}
