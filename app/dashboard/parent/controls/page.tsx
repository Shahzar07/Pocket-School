'use client';

import { useTranslation } from 'react-i18next';
import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { getChildrenProfiles } from '@/lib/db';
import { authedFetch } from '@/lib/api-client';
import { useAuthSTORE } from '@/hooks/use-auth';
import { FeatureGate } from '@/components/scope-c/feature-gate';
import { DashHeader, DashPage, Panel, PanelHeader } from '@/components/dash-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function ParentControlsPage() {
  const { t } = useTranslation();
  const { user } = useAuthSTORE();
  const [children, setChildren] = useState<{id: string; name: string}[]>([]);
  const [studentId, setStudentId] = useState('');
  const [loadedId, setLoadedId] = useState('');
  const [timeZone, setZone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setStudentId('');
    setLoadedId('');
    setChildren([]);
    setError('');
    if (!user) return;
    getChildrenProfiles(user.uid).then(rows => {
      if (!active) return;
      setChildren(rows.map(row => ({ id: row.id, name: row.data.name || 'Student' })));
      setStudentId(rows[0]?.id || '');
      if (!rows.length) setError('Link a child to manage their controls.');
    }).catch(() => { if (active) setError('Linked children could not be loaded.'); });
    return () => { active = false; };
  }, [user, attempt]);
  const [communityEnabled, setCommunity] = useState(true);
  const [messagingEnabled, setMessaging] = useState(true);
  const [snapEnabled, setSnap] = useState(true);
  const [quietStart, setQuietStart] = useState('21:00');
  const [quietEnd, setQuietEnd] = useState('07:00');

  useEffect(() => {
    if (!studentId) return;
    let active = true;
    setLoadedId('');
    setError('');
    authedFetch(`/api/community/parent-controls?studentId=${encodeURIComponent(studentId)}`).then((data) => {
      if (!active) return;
      setLoadedId(studentId);
      setZone(typeof data.timeZone === 'string' && data.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone);
      setCommunity(data.communityEnabled !== false);
      setMessaging(data.messagingEnabled !== false);
      setSnap(data.snapEnabled !== false);
      setQuietStart(typeof data.quietStart === 'string' ? data.quietStart : '21:00');
      setQuietEnd(typeof data.quietEnd === 'string' ? data.quietEnd : '07:00');
    }).catch(() => { if (active) setError('Controls could not be loaded.'); });
    return () => { active = false; };
  }, [studentId]);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!studentId || studentId !== loadedId || saving) return;
    setSaving(true);
    authedFetch('/api/community/parent-controls', {
      method: 'POST',
      body: JSON.stringify({ studentId, communityEnabled, messagingEnabled, snapEnabled, quietStart, quietEnd, timeZone }),
    }).then(() => toast.success('Controls saved.'))
      .catch((error: Error) => toast.error(error.message)).finally(() => setSaving(false));
  };

  return (
    <FeatureGate flag="community">
      <DashPage>
        <DashHeader eyebrow="Parent" title="Controls" accent="and quiet hours" description="Turn community, messaging, or snap off for a linked child. Explore stays closed for minors. Quiet hours hold channel messages until morning." />
        <Panel>
          <PanelHeader title="Linked child" />
          <form onSubmit={save} className="space-y-3 max-w-md">
            {children.length > 0 && <select className="w-full rounded-xl border bg-card p-3" aria-label="Linked child" value={studentId} disabled={saving} onChange={event => setStudentId(event.target.value)}>
              {children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>}
            {error ? <p role="alert">{error} <button type="button" className="underline" onClick={() => setAttempt(n => n + 1)}>{t('launch.retry', "Retry")}</button></p>
              : !studentId || loadedId !== studentId ? <p role="status">{t('launch.loadingControls', "Loading controls…")}</p>
              : <fieldset className="space-y-3" disabled={saving}>
            <legend className="text-sm text-muted-foreground">Quiet hours in {timeZone}</legend>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={communityEnabled} onChange={(event) => setCommunity(event.target.checked)} /> Community</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={messagingEnabled} onChange={(event) => setMessaging(event.target.checked)} /> Messaging</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={snapEnabled} onChange={(event) => setSnap(event.target.checked)} /> Snap and solve</label>
            <div className="flex gap-2">
              <Input type="time" value={quietStart} onChange={(event) => setQuietStart(event.target.value)} aria-label="Quiet hours start" className="rounded-xl" />
              <Input type="time" value={quietEnd} onChange={(event) => setQuietEnd(event.target.value)} aria-label="Quiet hours end" className="rounded-xl" />
            </div>
            <Button type="submit" className="rounded-xl">{saving ? "Saving…" : "Save"}</Button>
            </fieldset>}
          </form>
        </Panel>
      </DashPage>
    </FeatureGate>
  );
}
