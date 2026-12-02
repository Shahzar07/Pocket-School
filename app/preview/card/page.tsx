import { IdCardPanel } from '@/components/cards/id-card-panel';
import { POKET_SAMPLE_CARD, ROCHFORD_DEMO_CARD } from '@/lib/cards/id-face';

export default function PreviewCardPage() {
  return (
    <main className="min-h-screen bg-muted px-4 py-10">
      <div className="mx-auto flex max-w-3xl flex-col gap-10">
        <section className="space-y-3">
          <p className="text-xs font-medium text-primary">Poket School sample</p>
          <IdCardPanel view={POKET_SAMPLE_CARD} />
        </section>
        <section className="space-y-3">
          <p className="text-xs font-medium text-primary">Rochford demo · Rochford&apos;s International School</p>
          <IdCardPanel view={ROCHFORD_DEMO_CARD} />
        </section>
      </div>
    </main>
  );
}
