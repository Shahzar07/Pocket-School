'use client';

import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useReducedMotion } from 'motion/react';

// EvilCharts recharts-chart + gradient area pattern, reduced to one series.
// Both themes already expose --chart-1, so no inline style injection needed.
export default function ActivityChart({ series, label }: { series: number[]; label: string }) {
  const id = useId().replace(/[^\w-]/g, '');
  const still = useReducedMotion();
  const points = series.map((value, i) => ({ value, period: i + 1 }));
  return (
    <div data-slot="chart" data-chart={`chart-${id}`} className="min-h-0 w-full min-w-0 text-xs">
      <span className="sr-only">{label} · {series.join(', ')}</span>
      <ResponsiveContainer width="100%" height={74} initialDimension={{ width: 220, height: 74 }}>
        <AreaChart data={points} margin={{ left: 6, right: 6, bottom: 3, top: 9 }} title={label} accessibilityLayer>
          <defs>
            <linearGradient id={`curve-${id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.26} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--chart-1)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => active && payload?.length ? (
              <span className="rounded-lg bg-foreground px-2 py-1 font-medium text-background">
                {label} · {payload[0].value}
              </span>
            ) : null}
          />
          <Area type="monotone" dataKey="value" name={label} stroke="var(--chart-1)" strokeWidth={2.25}
            fill={`url(#curve-${id})`} fillOpacity={1} isAnimationActive={still === false}
            animationDuration={440} dot={{ r: 2.8, fill: 'var(--card)', strokeWidth: 1.8 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
