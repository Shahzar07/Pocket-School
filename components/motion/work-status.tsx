'use client';

import { useEffect, useState } from 'react';
import { BorderBeam } from 'border-beam';
import { useReducedMotion } from 'motion/react';

// Keep the label visible immediately. Only animate work that lasts >3s.
export function WorkStatus({ label }: { label: string }) {
  const [slow, setSlow] = useState(false);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(timer);
  }, [still]);
  return (
    <div role="status" className="w-fit max-w-full">
      <BorderBeam size="sm" colorVariant="ocean" active={slow && !still} borderRadius={12}>
        <p className="rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground">{label}</p>
      </BorderBeam>
    </div>
  );
}
