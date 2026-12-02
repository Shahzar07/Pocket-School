import { SchoolMarquee } from '@/components/landing/school-strip';

const NAMES = ['North Academy', 'Harbour Tuition', 'Lakeside School', 'East Court', 'Sri Kuala'];

/** Static homepage strip and lead list. Names here are samples, not live records. */
export default function SchoolPreviewPage() {
  return (
    <main className="min-h-screen bg-[#F6F1E7]">
      <SchoolMarquee names={NAMES} />
      <section className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-[12px] font-medium text-primary">Super admin</p>
        <h1 className="mt-2 font-heading text-3xl text-foreground">School leads</h1>
        <p className="mt-2 text-sm text-foreground/80">Self-reported schools are not institution members. Homepage toggles start off.</p>
        <table className="mt-4 w-full overflow-hidden rounded-2xl bg-white text-sm">
          <thead>
            <tr className="text-left text-[12px] text-foreground/60">
              <th className="px-4 py-3">School</th>
              <th className="px-4 py-3">Place</th>
              <th className="px-4 py-3">Students</th>
              <th className="px-4 py-3">Homepage</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-foreground/10">
              <td className="px-4 py-3 font-semibold text-foreground">Harbour Tuition</td>
              <td className="px-4 py-3">MY · Penang</td>
              <td className="px-4 py-3">4</td>
              <td className="px-4 py-3 text-primary">On</td>
            </tr>
            <tr className="border-t border-foreground/10">
              <td className="px-4 py-3 font-semibold text-foreground">Quiet School</td>
              <td className="px-4 py-3">MY · Selangor</td>
              <td className="px-4 py-3">9</td>
              <td className="px-4 py-3">Off</td>
            </tr>
          </tbody>
        </table>
      </section>
    </main>
  );
}
