import type { AdherenceRow } from '@/lib/study/planner';

export function ClassAdherence({ classRate, rows }: { classRate: number; rows: AdherenceRow[] }) {
  return (
    <section aria-label="Class goal adherence" className="rounded-[28px] border border-border bg-white p-5">
      <p className="text-[12px] font-medium text-primary">Class</p>
      <h2 className="font-heading text-2xl text-foreground">Goal adherence</h2>
      <p className="mt-1 text-sm text-primary">Every goal counts, including ones a student set. Titles are on the student list.</p>
      <p className="mt-4 font-heading text-4xl text-foreground">{classRate}%</p>
      <ul className="mt-4 divide-y divide-border">
        {rows.length === 0 ? <li className="py-3 text-sm text-foreground">No goals in this class yet.</li> : rows.map((row) => (
          <li key={row.studentId} className="flex items-center justify-between gap-3 py-3">
            <span className="text-sm font-semibold text-foreground">{row.name}</span>
            <span className="text-sm text-primary">{row.onTime} of {row.assigned} on time · {row.rate}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
