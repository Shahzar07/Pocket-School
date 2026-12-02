'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { WallScreen } from '@/components/wall/wall-screen';

export default function ProfileWallPage() {
  const params = useParams<{ handle: string }>();
  const handle = typeof params?.handle === 'string' ? params.handle : '';
  return (
    <main className="min-h-screen bg-muted">
      <header className="flex h-14 items-center justify-between border-b border-border bg-white px-4">
        <Link href="/" className="font-heading text-xl text-foreground">Poket School</Link>
        <Link href="/dashboard/community" className="text-sm font-semibold text-primary">School wall</Link>
      </header>
      <WallScreen profileHandle={handle} />
    </main>
  );
}
