import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { PathwayFlow } from '@/components/flow/pathway-flow';
import { MarketingHero } from '@/components/marketing/illustrations';
import type { MarketPage } from '@/lib/marketing/pages';
import { PATHWAY_STEPS } from '@/lib/flow/pathways';
import { MARKET_BRAND } from '@/lib/marketing/nav';

export function ProductView({ page }: { page: MarketPage }) {
  const [primary] = page.links;
  const showPathway = PATHWAY_STEPS.some((step) => step.id === page.slug);
  return (
    <article className="bg-background text-foreground" data-theme-surface="page" style={{ fontFamily: 'var(--font-sans)' }}>
      <header className="market-intro">
        <MarketingHero slug={page.slug}>
          <p className="text-xs font-medium text-primary">{MARKET_BRAND}</p>
          <h1 className="mt-3 text-4xl leading-tight sm:text-5xl" style={{ fontFamily: 'var(--font-heading)' }}>{page.title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">{page.lede}</p>
          {primary && (
            <Link className="market-start" href={primary.href}>
              {primary.label}<ArrowRight size={18} aria-hidden="true" className="rtl:rotate-180" />
            </Link>
          )}
        </MarketingHero>
      </header>
      <div className="mx-auto max-w-5xl space-y-10 px-6 py-12">
        {showPathway ? <PathwayFlow currentId={page.slug} /> : null}
        {page.sections.map((section) => (
          <section key={section.heading} className="market-topic">
            <div>
              <h2 className="text-2xl" style={{ fontFamily: 'var(--font-heading)' }}>{section.heading}</h2>
              <p className="mt-3 text-sm leading-relaxed text-foreground/85">{section.body}</p>
            </div>
            <ul className="space-y-3 text-sm">
              {section.points.map((point) => <li key={point} className="flex items-start gap-3"><Check size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />{point}</li>)}
            </ul>
          </section>
        ))}
        <div className="flex flex-wrap gap-3">
          {page.links.map((link) => (
            link.href.startsWith('mailto:') ? (
              <a key={link.href} className="inline-flex min-h-11 items-center rounded-full bg-secondary px-4 text-sm font-semibold text-foreground" href={link.href}>{link.label}</a>
            ) : (
              <Link key={link.href} className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground" href={link.href}>{link.label}</Link>
            )
          ))}
        </div>
      </div>
    </article>
  );
}
