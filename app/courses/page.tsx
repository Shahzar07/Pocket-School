'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Mail, Search, Sparkles, X } from 'lucide-react';
import { getPublicCourses, type Course, type CourseType } from '@/lib/db';
import { catalogueListed } from '@/lib/courses/placement';
import { FeaturedShowcase } from '@/components/courses/featured-showcase';
import { filterCatalog, recommend } from '@/lib/learning';
import { productAccess, previewViewer } from '@/lib/allocation';
import { coursePriceType, freePreviewCount, courseMinTier, tierDefinition } from '@/lib/entitlements';
import { useTranslation } from 'react-i18next';
import { usePricing } from '@/hooks/use-pricing';
import { useWhiteLabel } from '@/components/white-label-provider';
import { filterTenantCatalogue } from '@/lib/tenant-host';
import { listCatalogue } from '@/lib/institution-store';
import { useAuthSTORE } from '@/hooks/use-auth';
import { PublicFlow } from '@/components/school-desk/route-desk';
import { LEARNER_LEVELS } from '@/lib/levels';
import { hasCoverArt, jacketFor } from '@/lib/reads/jacket';

type TypeFilter = CourseType | 'all';
type Sort = 'recommended' | 'priceLow' | 'priceHigh';
type T = (key: string, options?: Record<string, unknown>) => string;

const TYPE_FILTERS: { id: TypeFilter; labelKey: string }[] = [
  { id: 'all', labelKey: 'market.all' },
  { id: 'course', labelKey: 'market.courses' },
  { id: 'ebook', labelKey: 'market.ebooks' },
  { id: 'exam', labelKey: 'market.exams' },
  { id: 'solutions', labelKey: 'market.solutions' },
  { id: 'paper', labelKey: 'market.papers' },
  { id: 'bundle', labelKey: 'market.bundles' },
];

const TYPE_LABEL_KEYS: Record<string, string> = {
  course: 'market.course',
  ebook: 'market.ebooks',
  exam: 'market.exams',
  solutions: 'market.solutions',
  paper: 'market.papers',
  bundle: 'market.bundles',
};

const SORTS: { id: Sort; labelKey: string }[] = [
  { id: 'recommended', labelKey: 'market.sortRecommended' },
  { id: 'priceLow', labelKey: 'market.sortPriceLow' },
  { id: 'priceHigh', labelKey: 'market.sortPriceHigh' },
];

/** Note for the free lessons at the start of a paid course. */
function freePreviewLabel(c: Course, t: T): string {
  if (coursePriceType(c) === 'FREE') return t('market.freeCourse');
  const n = freePreviewCount(c);
  if (n === Number.MAX_SAFE_INTEGER || n <= 0) return '';
  return t(n === 1 ? 'market.freeLesson' : 'market.freeLessons', { count: n });
}

/** Which subscription includes this course, when it isn't a one-off purchase. */
function tierBadge(c: Course): string {
  if (coursePriceType(c) !== 'SUBSCRIPTION_INCLUDED') return '';
  const tier = courseMinTier(c);
  return tier > 0 ? tierDefinition(tier).name : '';
}

/** "SHAHZAR RAYYAN" reads as shouting on a card; names keep their own case otherwise. */
function ownerLabel(name?: string): string {
  const value = (name ?? '').trim() || 'Poket School';
  if (value !== value.toUpperCase() || !/[A-Z]/.test(value)) return value;
  return value.toLowerCase().replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
}

const price = (c: Course) => (c.price && c.price > 0 ? c.price : 0);

export default function MarketplacePage() {
  const { t } = useTranslation();
  const { institution } = useWhiteLabel();
  const account = useAuthSTORE((state) => state.profile);
  const [memberCourseIds, setMemberCourseIds] = useState<string[]>([]);
  const { courseLabel, courseConversion } = usePricing();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [levelFilter, setLevelFilter] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('recommended');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setFailed(false);
        setLoading(true);
        const list = await getPublicCourses();
        if (!cancelled) setCourses(list);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [attempt]);

  useEffect(() => {
    if (!institution || account?.institutionId !== institution.id) {
      setMemberCourseIds([]);
      return;
    }
    let cancelled = false;
    listCatalogue(institution.id)
      .then((items) => {
        if (!cancelled) setMemberCourseIds(items.filter((item) => item.kind === 'course').map((item) => item.refId));
      })
      .catch(() => { if (!cancelled) setMemberCourseIds([]); });
    return () => { cancelled = true; };
  }, [account?.institutionId, institution]);

  const visible = useMemo(
    () => filterTenantCatalogue(
      courses.filter(course => catalogueListed(course) && productAccess(course, previewViewer('guest')).listed),
      institution,
      memberCourseIds,
    ),
    [courses, institution, memberCourseIds],
  );

  const subjects = useMemo(() => {
    const names = visible.map(course => course.subject).filter((name): name is string => !!name);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [visible]);

  // Each group counts against the other active filters, so a number always
  // says what clicking that row would show.
  const match = useMemo(() => (
    (opts: { type?: TypeFilter; level?: string; subject?: string }) => {
      const type = opts.type ?? typeFilter;
      const level = opts.level ?? levelFilter;
      const subject = opts.subject ?? subjectFilter;
      return filterCatalog(visible, {
        q: search,
        level: level === 'All' ? '' : level,
        subject: subject === 'All' ? '' : subject,
      }).filter(course => type === 'all' || (course.type ?? 'course') === type);
    }
  ), [visible, search, typeFilter, levelFilter, subjectFilter]);

  const filtered = useMemo(() => {
    const list = match({});
    if (sort === 'priceLow') return [...list].sort((a, b) => price(a) - price(b));
    if (sort === 'priceHigh') return [...list].sort((a, b) => price(b) - price(a));
    return list;
  }, [match, sort]);

  const typeRows = TYPE_FILTERS
    .map(f => ({ id: f.id, label: t(f.labelKey), count: match({ type: f.id }).length }))
    .filter(row => row.id === 'all' || row.count > 0 || row.id === typeFilter);
  const levelRows = [
    { id: 'All', label: t('market.levelAll'), count: match({ level: 'All' }).length },
    ...LEARNER_LEVELS.map(level => ({ id: level.label, label: level.label, count: match({ level: level.label }).length })),
  ].filter(row => row.id === 'All' || row.count > 0 || row.id === levelFilter);
  const subjectRows = [
    { id: 'All', label: t('market.allSubjects'), count: match({ subject: 'All' }).length },
    ...subjects.map(subject => ({ id: subject, label: subject, count: match({ subject }).length })),
  ];

  const narrowed = search.trim() !== '' || typeFilter !== 'all' || levelFilter !== 'All' || subjectFilter !== 'All';
  const suggested = useMemo(
    () => (narrowed && filtered[0] ? recommend(visible, filtered[0]).filter(c => !filtered.some(f => f.id === c.id)) : []),
    [visible, filtered, narrowed],
  );

  const clear = () => {
    setSearch('');
    setTypeFilter('all');
    setLevelFilter('All');
    setSubjectFilter('All');
  };

  const catalogueEmpty = !failed && !loading && visible.length === 0;

  return (
    <div className="min-h-screen bg-background">
      <PublicFlow flow="marketplace" />

      <header className="border-b border-border">
        <div className="mx-auto max-w-[1240px] px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
          <p className="text-[13px] font-medium text-primary">{t('market.badge')}</p>
          <h1 className="mt-3 max-w-3xl text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-foreground sm:text-[44px]">
            {t('market.titleStart')} {t('market.titleEnd')}
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            {t('market.subtitle')}
          </p>
          {!catalogueEmpty && (
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="relative flex h-11 items-center sm:flex-1 rounded-lg border border-border bg-card transition-colors focus-within:border-primary sm:max-w-xl">
                <Search className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                <span className="sr-only">{t('market.search')}</span>
                <input
                  type="search"
                  placeholder={t('market.search')}
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="mr-2 grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={t('market.clear')}
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </label>
            </div>
          )}
        </div>
      </header>

      <div id="featured" className="mx-auto max-w-[1240px] px-4 sm:px-6 [&:has(>*)]:pt-8">
        <FeaturedShowcase variant="hero" />
      </div>

      {catalogueEmpty ? (
        <OpeningSoon t={t} />
      ) : (
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:py-10">
          {/* Filters: a sidebar on desktop, three selects on small screens. */}
          <aside className="hidden lg:block" aria-label={t('market.filters')}>
            <div className="sticky top-24 flex flex-col gap-7">
              <FilterGroup title={t('market.filterType')} rows={typeRows} value={typeFilter} onChange={v => setTypeFilter(v as TypeFilter)} />
              <FilterGroup title={t('market.filterLevel')} rows={levelRows} value={levelFilter} onChange={setLevelFilter} />
              {subjects.length > 0 && (
                <FilterGroup title={t('market.filterSubject')} rows={subjectRows} value={subjectFilter} onChange={setSubjectFilter} />
              )}
            </div>
          </aside>

          <section className="min-w-0">
            <div className="grid grid-cols-3 gap-2 lg:hidden">
              <MobileSelect label={t('market.filterType')} value={typeFilter} rows={typeRows} onChange={v => setTypeFilter(v as TypeFilter)} />
              <MobileSelect label={t('market.filterLevel')} value={levelFilter} rows={levelRows} onChange={setLevelFilter} />
              {subjects.length > 0 && (
                <MobileSelect label={t('market.filterSubject')} value={subjectFilter} rows={subjectRows} onChange={setSubjectFilter} />
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-b border-border pb-3 lg:mt-0">
              <p className="text-[14px] text-muted-foreground tabular-nums" aria-live="polite">
                {loading || failed ? ' ' : t(filtered.length === 1 ? 'market.resultOne' : 'market.resultMany', { count: filtered.length })}
                {narrowed && !loading && (
                  <button type="button" onClick={clear} className="ml-3 font-medium text-foreground underline-offset-4 hover:underline">
                    {t('market.clear')}
                  </button>
                )}
              </p>
              <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <span className="hidden sm:inline">{t('market.sort')}</span>
                <select
                  value={sort}
                  onChange={e => setSort(e.target.value as Sort)}
                  className="h-8 rounded-lg border border-border bg-card px-2.5 text-[13px] font-medium text-foreground outline-none focus-visible:border-primary"
                >
                  {SORTS.map(s => <option key={s.id} value={s.id}>{t(s.labelKey)}</option>)}
                </select>
              </label>
            </div>

            {loading && (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-hidden>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
                    <div className="aspect-[16/10] animate-pulse bg-muted" />
                    <div className="space-y-2 p-4">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
                      <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {failed && <div className="ps-surface p-6" role="alert">
              <h2 className="font-semibold">{t('launch.catalogueFailed', "The course catalogue could not be loaded.")}</h2>
              <button type="button" className="mt-2 min-h-11 font-semibold text-primary underline" onClick={() => setAttempt(n => n + 1)}>Try again</button>
            </div>}
            {!failed && !loading && filtered.length === 0 && (
              <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-16 text-center">
                <BookOpen className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                <p className="mt-3 text-[15px] text-foreground">{t('market.noMatch')}</p>
                <button
                  type="button"
                  onClick={clear}
                  className="mt-4 inline-flex h-9 items-center rounded-lg border border-border px-4 text-[14px] font-medium text-foreground hover:bg-muted"
                >
                  {t('market.clear')}
                </button>
              </div>
            )}

            {!loading && filtered.length > 0 && (
              <ul className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map(c => (
                  <li key={c.id}>
                    <CourseCard course={c} t={t} priceLabel={courseLabel} conversion={courseConversion} />
                  </li>
                ))}
              </ul>
            )}

            {!loading && suggested.length > 0 && filtered[0] && (
              <section className="mt-12 border-t border-border pt-6">
                <h2 className="text-[14px] font-medium text-foreground">
                  {t('market.related', { title: filtered[0].title })}
                </h2>
                <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
                  {suggested.map(course => (
                    <Link
                      key={course.id}
                      href={`/courses/${course.id}`}
                      className="flex w-[260px] shrink-0 items-center gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/20"
                    >
                      <span className="h-10 w-8 shrink-0 rounded-[3px]" style={{ background: jacketFor(course.id).cloth }} aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium text-foreground">{course.title}</span>
                        <span className="block truncate text-[12px] text-muted-foreground">{course.subject || course.level || t('market.course')}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

interface Row { id: string; label: string; count: number }

function FilterGroup({ title, rows, value, onChange }: { title: string; rows: Row[]; value: string; onChange: (id: string) => void }) {
  return (
    <div>
      <p className="px-2.5 pb-2 text-[12px] font-medium text-muted-foreground">{title}</p>
      <ul className="flex flex-col gap-0.5">
        {rows.map(row => {
          const active = row.id === value;
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onChange(row.id)}
                aria-pressed={active}
                data-filter-option
                className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[14px] transition-colors ${
                  active ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                }`}
              >
                <svg aria-hidden width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.65" className="shrink-0">
                  <path d="M3 8h10M8 3v10" />
                  <path d="m3 8 3.2 3.2L13 4.5" />
                </svg>
                <span className="min-w-0 flex-1 truncate text-start">{row.label}</span>
                <span className="font-mono text-[12px] tabular-nums text-muted-foreground">{row.count}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MobileSelect({ label, value, rows, onChange }: { label: string; value: string; rows: Row[]; onChange: (id: string) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[12px] font-medium text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="h-9 w-full min-w-0 rounded-lg border border-border bg-card px-2.5 text-[14px] text-foreground outline-none focus-visible:border-primary"
      >
        {rows.map(row => <option key={row.id} value={row.id}>{row.label} ({row.count})</option>)}
      </select>
    </label>
  );
}

function CourseCard({
  course: c,
  t,
  priceLabel,
  conversion,
}: {
  course: Course;
  t: T;
  priceLabel: (amount: number, currency?: string) => string;
  conversion: (amount?: number, currency?: string) => string | null | undefined;
}) {
  const typeLabel = t(TYPE_LABEL_KEYS[c.type ?? 'course'] ?? 'market.course');
  const preview = freePreviewLabel(c, t);
  const tier = tierBadge(c);
  const paid = !!c.price && c.price > 0;
  const approx = paid ? conversion(c.price, c.currency) : null;
  const meta = [c.level, c.durationHours ? t('market.hours', { count: c.durationHours }) : ''].filter(Boolean);

  return (
    <Link
      href={`/courses/${c.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-[border-color,box-shadow] hover:border-foreground/20 hover:shadow-[0_4px_16px_rgba(16,24,40,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <div className="relative aspect-[16/10] overflow-hidden border-b border-border">
        {hasCoverArt(c.thumbnailUrl) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <ClothCover course={c} typeLabel={typeLabel} />
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="truncate text-[12px] text-muted-foreground">
          {[typeLabel, c.subject].filter(Boolean).join(' · ')}
        </p>
        <h3 className="mt-1.5 line-clamp-2 text-[15px] font-medium leading-snug text-foreground group-hover:underline group-hover:decoration-foreground/30 group-hover:underline-offset-4">
          {c.title}
        </h3>
        <p className="mt-1 truncate text-[13px] text-muted-foreground">{ownerLabel(c.ownerName)}</p>
        {meta.length > 0 && (
          <p className="mt-2 truncate text-[12px] text-muted-foreground">{meta.join(' · ')}</p>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="text-[16px] font-medium tabular-nums text-foreground">
              {paid ? priceLabel(c.price!, c.currency) : t('market.free')}
            </span>
            {approx && (
              <span className="truncate text-[12px] tabular-nums text-muted-foreground">{t('market.approx', { amount: approx })}</span>
            )}
          </div>
          {(tier || (paid && preview)) && (
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {tier || preview}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

/** The course as a cloth-bound exercise book, when it has no cover picture. */
function ClothCover({ course: c, typeLabel }: { course: Course; typeLabel: string }) {
  const j = jacketFor(c.id);
  return (
    <div
      className="flex h-full w-full flex-col justify-between p-5 pl-7"
      style={{
        background: `linear-gradient(90deg, rgba(0,0,0,0.22) 0, rgba(0,0,0,0.22) 10px, rgba(255,255,255,0.06) 11px, transparent 12px), ${j.cloth}`,
        color: j.print,
      }}
      aria-hidden
    >
      <span className="text-[11px] font-medium opacity-75">{c.subject || typeLabel}</span>
      <span
        className="line-clamp-3 text-[22px] leading-[1.15]"
        style={{ fontFamily: 'var(--pk-serif, "Newsreader", Georgia, serif)' }}
      >
        {c.title}
      </span>
      <span className="flex items-center gap-2">
        <span className="h-px w-6" style={{ background: j.foil }} />
        <span className="text-[11px] opacity-75">{c.level || typeLabel}</span>
      </span>
    </div>
  );
}

function OpeningSoon({ t }: { t: T }) {
  return (
    <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-3xl">
        <p className="text-[13px] font-medium text-muted-foreground">{t('market.opening')}</p>
        <h2 className="mt-3 text-[28px] font-medium leading-tight tracking-[-0.01em] text-foreground sm:text-[32px]">{t('market.shelves')}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{t('market.shelvesBody')}</p>
      </div>
      <div className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-2">
        <Link href="/ai-studio" className="group flex items-start gap-3 rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0">
            <span className="block text-[14px] font-medium text-foreground">{t('market.meanwhile')}</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">{t('market.meanwhileBody')}</span>
            <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary">
              {t('market.openStudio')}
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
            </span>
          </span>
        </Link>
        <a
          href="mailto:educators@poketschool.ai?subject=Teach%20with%20Poket%20School"
          className="group flex items-start gap-3 rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20"
        >
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0">
            <span className="block text-[14px] font-medium text-foreground">{t('market.teach')}</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">{t('market.teachBody')}</span>
            <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary">
              educators@poketschool.ai
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
            </span>
          </span>
        </a>
      </div>
    </section>
  );
}
