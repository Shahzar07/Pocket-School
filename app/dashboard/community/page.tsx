'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ClassChannels } from '@/components/class-channels';
import { FeatureGate } from '@/components/scope-c/feature-gate';
import { WallScreen } from '@/components/wall/wall-screen';

function CommunityPageInner() {
  const params = useSearchParams();
  const channels = params.get('tab') === 'channels';
  return (
    <FeatureGate flag="community">
      <div className="mb-3 flex gap-2 px-3 pt-3">
        <a href="/dashboard/community" className={`inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold ${channels ? 'bg-muted text-primary' : 'border border-primary bg-secondary text-foreground'}`}>Wall</a>
        <a href="/dashboard/community?tab=channels" className={`inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold ${channels ? 'border border-primary bg-secondary text-foreground' : 'bg-muted text-primary'}`}>Class channels</a>
      </div>
      {channels ? <ClassChannels /> : <WallScreen />}
    </FeatureGate>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-foreground">Loading the wall…</p>}>
      <CommunityPageInner />
    </Suspense>
  );
}
