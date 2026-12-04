'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { ArrowRight, ArrowUp, ClipboardList, MessageSquare, Mic, NotebookPen } from 'lucide-react';
import { AiTeacherModal } from '@/components/ai-teacher-modal';
import { PublicToolShell } from '@/components/studio/tool-shell';
import { portraitAlt, teacherPortrait } from '@/lib/teacher-portrait';
import {
  AI_TEACHERS,
  teacherRosterCount,
  teacherShowingLine,
  CEFR_BANNER,
  CEFR_LEVELS,
  TEACHER_CATEGORIES,
  type AiTeacher,
  type TeacherCategory,
} from '@/lib/ai-teachers';

/** The teacher the hero preview shows. Her first sample question is the one asked. */
const FEATURED_ID = 'et-science';

export default function AiTeachersPage() {
  const [filter, setFilter] = useState<'All' | TeacherCategory>('All');
  const [selected, setSelected] = useState<AiTeacher | null>(null);

  const featured = AI_TEACHERS.find(teacher => teacher.id === FEATURED_ID) ?? AI_TEACHERS[0];
  const total = teacherRosterCount();

  const visible = useMemo(
    () => (filter === 'All' ? AI_TEACHERS : AI_TEACHERS.filter(teacher => teacher.category === filter)),
    [filter],
  );
  const showCefr = filter === 'All' || filter === 'Languages';

  return (
    <PublicToolShell>
      <div className="min-h-full bg-background text-foreground">
        {/* Hero: what a session is, shown with a real teacher. */}
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-6 py-16 lg:grid-cols-[1fr_minmax(0,560px)] lg:gap-16 lg:px-10 lg:py-20">
            <div className="max-w-[520px]">
              <p className="text-[13px] font-medium text-muted-foreground">AI Teachers</p>
              <h1 className="mt-4 font-heading text-[40px] font-medium leading-[1.04] tracking-[-0.03em] sm:text-[52px]">
                A subject teacher for every lesson, at any hour
              </h1>
              <p className="mt-5 text-[17px] leading-relaxed text-muted-foreground">
                {total} ET AI teachers, from Primary to A-Level and degree routes. Ask by voice or text and work through it step by step, with quizzes, practice problems and a shared workboard.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelected(featured)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-foreground px-5 text-[15px] font-medium text-background transition-opacity hover:opacity-90"
                >
                  Talk to {featured.name}
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                </button>
                <a href="#teachers" className="inline-flex h-11 items-center rounded-lg px-4 text-[15px] font-medium text-foreground transition-colors hover:bg-muted">
                  Browse all {total}
                </a>
              </div>
              <dl className="mt-10 grid max-w-[440px] grid-cols-3 gap-6 border-t border-border pt-6">
                <div>
                  <dt className="text-[13px] text-muted-foreground">Teachers</dt>
                  <dd className="mt-1 text-[18px] font-medium tabular-nums sm:text-[22px]">{total}</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-muted-foreground">Subject areas</dt>
                  <dd className="mt-1 text-[18px] font-medium tabular-nums sm:text-[22px]">{TEACHER_CATEGORIES.length}</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-muted-foreground">Ways to ask</dt>
                  <dd className="mt-1 text-[18px] font-medium sm:text-[22px]">Voice, text</dd>
                </div>
              </dl>
            </div>

            <SessionPreview teacher={featured} onOpen={() => setSelected(featured)} />
          </div>
        </section>

        {/* Roster */}
        <section id="teachers" className="scroll-mt-4">
          <div className="mx-auto max-w-[1200px] px-6 py-16 lg:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-heading text-[28px] font-medium tracking-[-0.02em] sm:text-[32px]">The faculty</h2>
                <p className="mt-2 text-[15px] text-muted-foreground">Pick a subject, open a teacher and start talking</p>
              </div>
              <p className="text-[13px] tabular-nums text-muted-foreground">{teacherShowingLine(visible.length)}</p>
            </div>

            <div className="mt-8 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Subject areas">
              {(['All', ...TEACHER_CATEGORIES] as const).map(category => {
                const active = filter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(category)}
                    className={`h-8 shrink-0 rounded-lg px-3 text-[13px] font-medium transition-colors ${
                      active ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visible.map(teacher => (
                <TeacherCard key={teacher.id} teacher={teacher} onOpen={() => setSelected(teacher)} />
              ))}
            </div>

            {visible.length === 0 && (
              <p className="py-20 text-center text-[15px] text-muted-foreground">No teachers in this subject yet</p>
            )}

            {showCefr && (
              <div className="mt-10 rounded-xl border border-border bg-card p-6">
                <p className="text-[13px] font-medium text-muted-foreground">Languages follow CEFR</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {CEFR_LEVELS.map(level => (
                    <span key={level.code} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-[13px]">
                      <span className="font-medium tabular-nums">{level.code}</span>
                      <span className="text-muted-foreground">{level.label}</span>
                    </span>
                  ))}
                </div>
                <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-muted-foreground">{CEFR_BANNER}</p>
              </div>
            )}
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-16 lg:grid-cols-2 lg:px-10">
            <div>
              <h2 className="font-heading text-[24px] font-medium tracking-[-0.02em]">Degrees and professional routes</h2>
              <p className="mt-3 max-w-[460px] text-[15px] leading-relaxed text-muted-foreground">
                Law, medicine, engineering and nursing teachers sit on the same faculty. The work is preparation. It is not an award from a university or an exam board.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-6">
              <h2 className="font-heading text-[24px] font-medium tracking-[-0.02em]">Know a great educator</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                Every ET AI teacher is modelled on a real teacher’s pedagogy. Partner educators give a short pedagogy interview, share their curriculum and approach, and earn a revenue share on every session their teacher runs.
              </p>
              <a
                href="mailto:educators@poketschool.ai?subject=Partner%20Educator%20Enquiry"
                className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-[14px] font-medium transition-colors hover:bg-muted"
              >
                Become a partner educator
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              </a>
              <p className="mt-3 text-[13px] text-muted-foreground">educators@poketschool.ai</p>
            </div>
          </div>
        </section>

        <AiTeacherModal teacher={selected} open={selected !== null} onOpenChange={open => !open && setSelected(null)} />
      </div>
    </PublicToolShell>
  );
}

/** A still frame of a real session: the teacher, one question from her list, her answer. */
function SessionPreview({ teacher, onOpen }: { teacher: AiTeacher; onOpen: () => void }) {
  const question = teacher.sampleQuestions?.[0] ?? 'Why does ice float?';
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(21,23,27,0.04),0_24px_48px_-32px_rgba(21,23,27,0.25)]">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Image src={teacherPortrait(teacher)} alt={portraitAlt(teacher.name)} width={36} height={36} className="h-9 w-9 rounded-full object-cover" />
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-tight">{teacher.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
            Available now
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1 text-muted-foreground">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-border"><Mic className="h-4 w-4" strokeWidth={1.5} aria-hidden /></span>
        </div>
      </div>

      <div className="flex gap-4 border-b border-border px-4 text-[13px]">
        <span className="flex items-center gap-1.5 border-b-2 border-foreground py-2.5 font-medium"><MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />Chat</span>
        <span className="flex items-center gap-1.5 py-2.5 text-muted-foreground"><ClipboardList className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />Workboard</span>
        <span className="flex items-center gap-1.5 py-2.5 text-muted-foreground"><NotebookPen className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />Notes</span>
      </div>

      <div className="space-y-4 bg-background/60 px-4 py-5">
        <div className="flex justify-end">
          <p className="max-w-[78%] rounded-2xl rounded-br-md bg-foreground px-4 py-2.5 text-[14px] text-background">{question}</p>
        </div>
        <div className="flex items-start gap-2.5">
          <Image src={teacherPortrait(teacher)} alt="" width={28} height={28} className="mt-0.5 h-7 w-7 rounded-full object-cover" />
          <div className="max-w-[84%] rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3 text-[14px] leading-relaxed">
            <p>Ice is less dense than liquid water, so it floats.</p>
            <p className="mt-2 text-muted-foreground">When water freezes, hydrogen bonds hold the molecules in an open, six-sided pattern. The same mass takes up about 9% more space.</p>
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-[13px]">
              <ClipboardList className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.5} aria-hidden />
              Quick check: does a lake freeze from the top or the bottom?
            </div>
          </div>
        </div>
      </div>

      <button type="button" onClick={onOpen} className="flex w-full items-center gap-2 border-t border-border px-4 py-3 text-left transition-colors hover:bg-muted/60">
        <span className="flex-1 text-[14px] text-muted-foreground">Message {teacher.name}</span>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground"><ArrowUp className="h-4 w-4" strokeWidth={1.75} aria-hidden /></span>
      </button>
    </div>
  );
}

function TeacherCard({ teacher, onOpen }: { teacher: AiTeacher; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-input focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <Image src={teacherPortrait(teacher)} alt={portraitAlt(teacher.name)} fill sizes="(max-width: 768px) 100vw, 300px" className="object-cover object-top" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-2">
          <h3 className="text-[16px] font-medium leading-tight">{teacher.name}</h3>
          <span className="h-1.5 w-1.5 rounded-full bg-primary" title="Available now" aria-label="Available now" />
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground line-clamp-1">{teacher.title}</p>
        <p className="mt-3 flex-1 text-[13px] leading-relaxed text-muted-foreground line-clamp-2">{teacher.tagline}</p>
        <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
          Start conversation
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
        </span>
      </div>
    </button>
  );
}
