'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUp, BookOpenText, ListChecks, Microscope, Sparkle } from 'lucide-react';
import { useAuthSTORE } from '@/hooks/use-auth';
import { sidebarTools, type SidebarTool } from '@/lib/studio/tool-inventory';
import { ToolGlyph } from '@/components/studio/tool-shell';
import '@/components/studio/studio-premium.css';

/** Plain-language line under each tool. Tools without a line still show. */
const BLURB: Record<string, string> = {
  'et-ai': 'Turn a topic into a lesson, quiz, flashcards, audio or video',
  'ai-teachers': 'Chat or talk live with a subject tutor',
  'et-maths': 'Snap or type a problem and solve it step by step',
  'et-exams': 'Plans, timed mocks and oral practice up to exam day',
  'official-exams': 'Official exam packs for every subject',
  'et-essays': 'Plan an essay and send it for teacher review',
  'essay-writer': 'Write an essay and get it graded',
  'research-helper': 'Find and check sources for a project',
  'study-planner': 'A weekly study plan built around your exams',
  planner: 'Your week, deadlines and study blocks',
  calendar: 'Terms, events and due dates',
  'teacher-toolkit': 'Lesson plans, rubrics and worksheets in minutes',
  'lesson-generator': 'Upload material and turn it into a lesson',
  'exam-builder': 'Build a test from your syllabus',
  'report-studio': 'Draft report comments for a class',
  'course-architect': 'Shape a full course and its units',
  'exam-packs': 'Edit the official exam packs',
  timetabler: 'Generate and adjust the school timetable',
  'parent-explainer': 'Understand this week’s learning in plain words',
  'book-studio': 'Write and illustrate a book, chapter by chapter',
  'ai-book-creator': 'Book Studio for your course catalogue',
  poketreads: 'Read, listen and keep your library',
  'creator-store': 'Sell what you make to other learners',
};

const GROUPS: { title: string; tone: string; ids: string[] }[] = [
  { title: 'Study', tone: 'study', ids: ['et-ai', 'ai-teachers', 'et-maths', 'et-exams', 'official-exams', 'et-essays', 'essay-writer', 'research-helper'] },
  { title: 'Teach', tone: 'teach', ids: ['teacher-toolkit', 'lesson-generator', 'exam-builder', 'report-studio', 'course-architect', 'exam-packs', 'timetabler'] },
  { title: 'Family', tone: 'family', ids: ['parent-explainer'] },
  { title: 'Create and read', tone: 'create', ids: ['book-studio', 'ai-book-creator', 'poketreads', 'creator-store'] },
  { title: 'Plan', tone: 'plan', ids: ['study-planner', 'planner', 'calendar'] },
];

const SUGGESTIONS = [
  { text: 'Explain photosynthesis with a diagram', Icon: Microscope },
  { text: 'Quiz me on quadratic equations', Icon: ListChecks },
  { text: 'Summarise the causes of World War I', Icon: BookOpenText },
];

function ToolCard({ tool, tone }: { tool: SidebarTool; tone: string }) {
  return (
    <Link href={tool.href} data-studio-hub-tool={tool.id} className="studio-tool group">
      <span className={`studio-tool__icon studio-tone-${tone}`}>
        <ToolGlyph name={tool.icon} />
      </span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span className="block text-[14px] font-semibold tracking-[-0.01em] text-[var(--studio-text)]">{tool.label}</span>
        {BLURB[tool.id] ? <span className="mt-1 block text-[13px] leading-snug text-[var(--studio-dim)]">{BLURB[tool.id]}</span> : null}
      </span>
      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--studio-faint)] opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100 rtl:-scale-x-100" aria-hidden />
    </Link>
  );
}

export default function AiStudioHub() {
  const router = useRouter();
  const profile = useAuthSTORE(state => state.profile);
  const [question, setQuestion] = useState('');
  const tools = sidebarTools(profile, 'dashboard').filter(tool => !tool.mode || BLURB[tool.id]);
  const byId = new Map(tools.map(tool => [tool.id, tool]));
  const placed = new Set<string>();
  const groups = GROUPS.map(group => {
    const items = group.ids.map(id => byId.get(id)).filter((tool): tool is SidebarTool => Boolean(tool));
    items.forEach(tool => placed.add(tool.id));
    return { title: group.title, tone: group.tone, items };
  }).filter(group => group.items.length > 0);
  const rest = tools.filter(tool => !placed.has(tool.id) && tool.id !== 'ai-studio');
  if (rest.length) groups.push({ title: 'More', tone: 'more', items: rest });

  const ask = (text: string) => {
    const q = text.trim();
    if (!q) return;
    router.push(`/dashboard/studio?q=${encodeURIComponent(q)}`);
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    ask(question);
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto" data-studio-hub="1">
      <div className="mx-auto w-full max-w-[1120px] px-4 pb-16 pt-12 sm:px-8 lg:pt-20">
        <section className="studio-hero mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-6 w-fit" style={{ ['--orb-size' as string]: '64px' }}><div className="studio-orb" aria-hidden /></div>
          <p className="studio-chip mx-auto !h-7 w-fit !cursor-default !px-3 text-[12px]">
            <Sparkle className="h-3.5 w-3.5 text-[var(--studio-accent-text)]" aria-hidden /> ET AI · AI Studio
          </p>
          <h1 className="studio-title mt-4">What are you <em>working on</em> today?</h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-[var(--studio-dim)]">
            Ask ET AI directly, or open one of the tools below. Everything you make is saved to your library.
          </p>

          <form onSubmit={onSubmit} className="mt-8 text-start">
            <div className="studio-composer">
              <div className="flex items-end gap-2 p-2.5 ps-5">
                <label htmlFor="studio-hub-ask" className="sr-only">Ask ET AI</label>
                <textarea
                  id="studio-hub-ask"
                  rows={2}
                  value={question}
                  onChange={event => setQuestion(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      ask(question);
                    }
                  }}
                  placeholder="Ask a question or name a topic"
                  className="min-h-[64px] flex-1 resize-none bg-transparent py-2.5 text-[16px] text-[var(--studio-text)] outline-none placeholder:text-[var(--studio-faint)]"
                />
                <button type="submit" aria-label="Ask ET AI" disabled={!question.trim()} className="studio-send">
                  <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
                </button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map(({ text, Icon }) => (
                <button key={text} type="button" onClick={() => ask(text)} className="studio-chip">
                  <Icon aria-hidden /> {text}
                </button>
              ))}
            </div>
          </form>
        </section>

        <div className="mt-16 space-y-10">
          {groups.map(group => (
            <section key={group.title} aria-labelledby={`hub-${group.title}`}>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 id={`hub-${group.title}`} className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--studio-text)]">{group.title}</h2>
                <span className="text-[12px] tabular-nums text-[var(--studio-faint)]">{group.items.length} {group.items.length === 1 ? 'tool' : 'tools'}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map(tool => <ToolCard key={tool.id} tool={tool} tone={group.tone} />)}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
