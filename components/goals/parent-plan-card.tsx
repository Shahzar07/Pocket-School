export function ParentPlanCard({
  childName,
  planned,
  actual,
  onTime,
  open,
  missed,
  rate,
  streak,
}: {
  childName: string;
  planned: number;
  actual: number;
  onTime: number;
  open: number;
  missed: number;
  rate: number;
  streak: number;
}) {
  const width = planned > 0 ? Math.min(100, Math.round((actual / planned) * 100)) : 0;
  return (
    <section aria-label={`${childName} goals`} className="rounded-[28px] border border-border bg-white p-5">
      <p className="text-[12px] font-medium text-primary">Today</p>
      <h2 className="font-heading text-2xl text-foreground">{childName}</h2>
      <p className="mt-1 text-sm text-primary">Plan against what was finished. Self-set goals are included.</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-secondary" style={{ width: `${width}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Planned', `${planned} min`],
          ['Studied', `${actual} min`],
          ['On time', String(onTime)],
          ['Still open', String(open)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-muted px-3 py-2">
            <dt className="text-[12px] font-medium text-primary">{label}</dt>
            <dd className="font-heading text-xl text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-foreground">
        {rate}% of visible goals are done. Streak {streak} {streak === 1 ? 'day' : 'days'}.
        {missed > 0 ? ` ${missed} missed and moved to catch-up.` : ''}
      </p>
    </section>
  );
}
