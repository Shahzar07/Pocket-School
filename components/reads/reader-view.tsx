'use client';
import openingClips from '@/lib/reads/opening-clips.json';
import { browserVoice } from '@/lib/speech/browser-voice';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import './shelf-hero.css';
import { narrators, isVoice } from '@/lib/speech/voices';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Bookmark, Headphones, Highlighter, Languages, List, MessageCircle, Pause, Type,
} from 'lucide-react';
import { useShelfProfile } from '@/components/shelf/profile-bar';
import { bearerHeaders } from '@/lib/api-client';
import { SAMPLE_OWNED, SAMPLE_READER } from '@/lib/reads/access';
import { decideBook } from '@/lib/platform/allocation';
import { editionFor } from '@/lib/platform/localization';
import { awardReading } from '@/lib/platform/gamification';
import { discussionSpace, suggestWinPost } from '@/lib/platform/community';
import { localDateKey } from '@/lib/platform/reading';
import { bookToShelf, visibleBooks } from '@/lib/shelf/catalogue';
import { recommend } from '@/lib/shelf/recommend';
import { useReadsT } from '@/lib/reads/i18n';
import { chapterProgress, paginateChapter, sentencesOf } from '@/lib/reads/paginate';
import { markdownForPageCount } from '@/lib/reads/page-count';
import { isPictureBook, pictureSpreads, readerFontFamily, readerTypeface, wordsOf, type ReaderTypeface } from '@/lib/reads/picture-book';
import { ChapterProse, proseForSpeech } from '@/components/reads/prose';
import { QUIET_LABEL, isQuietHour } from '@/lib/reads/quiet';
import { bookById } from '@/lib/reads/seed';
import { STUDIO_AUTOSAVE_KEY, usePublishedStudioBooks } from '@/components/reads/use-studio-shelf';
import { readAutosave } from '@/components/editor/use-autosave';
import type { Book, BookChapter } from '@/lib/reads/types';
import { ContentLanguageBar } from '@/components/content-language-bar';
import { useContentTranslation } from '@/hooks/use-content-translation';
import { contentCacheKey } from '@/lib/i18n/content-translation';
import { LANGUAGES, readLanguage, textDirection } from '@/lib/languages';
import {
  addNote, addSessionSeconds, bookmarks, notesFor, progressMap, readerPrefs, saveProgress,
  saveReaderPrefs, toggleBookmark, type ReaderPrefs,
} from '@/lib/shelf/storage';

/** Page counts for a closed chapter use a translation already saved on this device. */
function cachedChapterMarkdown(
  id: string,
  language: string,
  fields: { title: string; markdown: string },
): string | undefined {
  if (typeof window === 'undefined' || !language || language === 'en') return undefined;
  try {
    const raw = window.localStorage.getItem(contentCacheKey(id, language, fields));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { markdown?: unknown };
    return typeof parsed.markdown === 'string' && parsed.markdown.trim() ? parsed.markdown : undefined;
  } catch {
    return undefined;
  }
}

const THEMES = {
  light: { bg: '#E9F7FA', fg: '#1C2422', muted: '#5E6B68', paper: '#FFFFFF' },
  sepia: { bg: '#E9F7FA', fg: '#121E22', muted: '#1E6A83', paper: '#E9F7FA' },
  dark: { bg: '#14181C', fg: '#E9F7FA', muted: '#A39B90', paper: '#1C2228' },
} as const;

export function Reader({ bookId, initialLang, preview = false }: { bookId: string; initialLang?: string; preview?: boolean }) {
  const t = useReadsT();
  const router = useRouter();
  const studioBooks = usePublishedStudioBooks();
  const [draft, setDraft] = useState<Book | null>(null);
  useEffect(() => {
    if (!preview) return;
    const saved = readAutosave<Book[]>(STUDIO_AUTOSAVE_KEY) ?? [];
    setDraft(saved.find(item => item.id === bookId) ?? null);
  }, [preview, bookId]);
  const studioCopy = preview && draft?.id === bookId ? draft : null;
  const authorPreview = Boolean(studioCopy && studioCopy.status !== 'published');
  const book = (authorPreview ? studioCopy : null) ?? bookById(bookId) ?? studioBooks.find(item => item.id === bookId && item.status === 'published');
  const { profile, ready } = useShelfProfile();
  const [prefs, setPrefs] = useState<ReaderPrefs>({ theme: 'sepia', font: 19, spacing: 1.75, dyslexia: false });
  const [chapterIndex, setChapterIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [panel, setPanel] = useState<'none' | 'type' | 'contents' | 'notes' | 'ask'>('none');
  const [lang, setLang] = useState(initialLang || 'en');
  const [listening, setListening] = useState(false);
  const [sentence, setSentence] = useState(-1);
  const [word, setWord] = useState(-1);
  const [timer, setTimer] = useState<'counting' | 'idle' | 'hidden' | 'quiet'>('counting');
  const [seconds, setSeconds] = useState(0);
  const [goalStatus, setGoalStatus] = useState<string | null>(null);
  const [finishNote, setFinishNote] = useState<string | null>(null);
  const [marks, setMarks] = useState<ReturnType<typeof bookmarks>>([]);
  const [notes, setNotes] = useState<ReturnType<typeof notesFor>>([]);
  const [selection, setSelection] = useState('');
  const [definition, setDefinition] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [quizPick, setQuizPick] = useState<Record<number, string>>({});
  const [placed, setPlaced] = useState(false);
  const idle = useRef(Date.now());
  const spoken = useRef<AbortController | null>(null);
  const replay = useRef(new Map<string,Blob>());
  useEffect(() => { replay.current.clear(); }, [bookId, chapterIndex, pageIndex, prefs.voiceURI, lang]);
  const [notice, setNotice] = useState('');
  const swipe = useRef<{x:number;y:number} | null>(null);

  useEffect(() => {
    const stored = readerPrefs();
    if (initialLang) stored.lang = initialLang;
    setPrefs(stored);
    setLang(stored.lang || initialLang || readLanguage());
    const onLang = () => {
      const current = readerPrefs();
      if (!current.lang && !initialLang) setLang(readLanguage());
    };
    window.addEventListener('pocket-school-lang-change', onLang);
    return () => window.removeEventListener('pocket-school-lang-change', onLang);
  }, [initialLang]);

  useEffect(() => {
    if (!ready || !book) return;
    const saved = progressMap(profile.id)[book.id];
    if (saved) {
      setChapterIndex(saved.chapterIndex);
      setPageIndex(saved.pageIndex);
    }
    setMarks(bookmarks(profile.id, book.id));
    setNotes(notesFor(profile.id, book.id));
    setPlaced(true);
    try {
      localStorage.setItem(`poket-offline:${book.id}`, JSON.stringify({ id: book.id, title: book.title, savedAt: Date.now() }));
    } catch { /* private mode */ }
  }, [ready, profile.id, book]);

  const edition = useMemo(() => (book ? editionFor(book, lang) : null), [book, lang]);
  const savedEdition = Boolean(edition && !edition.machine && edition.locale !== 'en');
  const chapters: BookChapter[] = useMemo(() => {
    if (!book || !edition) return [];
    return book.chapters.map(chapter => {
      const translated = edition.chapters.find(c => c.id === chapter.id);
      return translated ? { ...chapter, title: translated.title, markdown: translated.markdown } : chapter;
    });
  }, [book, edition]);

  const chapter = chapters[chapterIndex];
  const machine = Boolean(edition?.machine);
  const chapterTranslation = useContentTranslation(
    `book:${book?.id ?? bookId}:${chapter?.id ?? 'chapter'}`,
    { title: chapter?.title ?? '', markdown: chapter?.markdown ?? '' },
    lang,
    Boolean(machine && chapter),
  );
  const readingTitle = machine ? (chapterTranslation.values.title || chapter?.title || '') : (chapter?.title ?? '');
  const readingMarkdown = machine ? (chapterTranslation.values.markdown || chapter?.markdown || '') : (chapter?.markdown ?? '');
  const endOnArrival = useRef(false);
  const scriptDir = textDirection(chapterTranslation.showOriginal || !machine ? 'en' : lang);
  const picture = isPictureBook(book);
  const spreads = useMemo(() => pictureSpreads(readingMarkdown), [readingMarkdown]);
  const pages = useMemo(
    () => (picture ? spreads.map(spread => spread.text) : paginateChapter(readingMarkdown)),
    [picture, spreads, readingMarkdown],
  );
  const page = pages[Math.min(pageIndex, Math.max(0, pages.length - 1))] ?? '';
  const spread = picture ? spreads[Math.min(pageIndex, Math.max(0, spreads.length - 1))] : null;
  const pageCountOf = (index: number) => {
    const chapterAt = chapters[index];
    const source = chapterAt?.markdown ?? '';
    const fields = { title: chapterAt?.title ?? '', markdown: source };
    const translated = index === chapterIndex
      ? (chapterTranslation.showOriginal ? undefined : chapterTranslation.values.markdown)
      : cachedChapterMarkdown(`book:${book?.id ?? bookId}:${chapterAt?.id ?? 'chapter'}`, lang, fields);
    const markdown = markdownForPageCount(source, translated, machine);
    return picture ? pictureSpreads(markdown).length : paginateChapter(markdown).length;
  };
  const access = book && chapter ? decideBook(book, SAMPLE_READER, { ownedIds: SAMPLE_OWNED, chapter }) : null;
  const upNext = useMemo(() => {
    if (!book) return [];
    const source = bookToShelf(book, SAMPLE_READER, SAMPLE_OWNED);
    const others = visibleBooks(profile.maxAge)
      .filter(item => item.id !== book.id)
      .map(item => bookToShelf(item, SAMPLE_READER, SAMPLE_OWNED));
    return recommend(others, source, 3);
  }, [book, profile.maxAge]);
  const locked = authorPreview ? false : (access ? !access.allowed : true);
  const theme = THEMES[prefs.theme];
  const percent = book ? chapterProgress(chapterIndex, pageIndex, chapters.length, pages.length) : 0;
  const marked = marks.some(m => m.chapterIndex === chapterIndex && m.pageIndex === pageIndex);

  const persist = useCallback((c: number, p: number) => {
    if (!book || !ready || !placed) return;
    const nextPercent = chapterProgress(c, p, chapters.length, pageCountOf(c));
    saveProgress(profile.id, book.id, { chapterIndex: c, pageIndex: p, percent: nextPercent, updatedAt: Date.now() });
  }, [
    book, chapters, chapterIndex, machine, picture, profile.id, ready, placed, lang,
    chapterTranslation.showOriginal, chapterTranslation.values.markdown,
  ]);

  useEffect(() => {
    if (endOnArrival.current) {
      if (pages.length === 0) return;
      if (machine && (chapterTranslation.status === 'loading' || chapterTranslation.status === 'source')) return;
      endOnArrival.current = false;
      const last = pages.length - 1;
      setPageIndex(last);
      persist(chapterIndex, last);
      return;
    }
    if (pages.length > 0 && pageIndex >= pages.length) setPageIndex(pages.length - 1);
  }, [chapterIndex, chapterTranslation.status, machine, pageIndex, pages.length, persist]);

  const go = (c: number, p: number, direction: 1 | -1) => {
    setDir(direction);
    setChapterIndex(c);
    setPageIndex(p);
    setSentence(-1);
    setWord(-1);
    persist(c, p);
    window.scrollTo(0,0);
    setPanel("none");
    stopListen();
  };

  const next = () => {
    if (pageIndex < pages.length - 1) go(chapterIndex, pageIndex + 1, 1);
    else if (chapterIndex < chapters.length - 1) go(chapterIndex + 1, 0, 1);
  };
  const prev = () => {
    if (pageIndex > 0) go(chapterIndex, pageIndex - 1, -1);
    else if (chapterIndex > 0) {
      endOnArrival.current = true;
      const cachedPages = pageCountOf(chapterIndex - 1);
      go(chapterIndex - 1, Math.max(0, cachedPages - 1), -1);
    }
  };

  useEffect(() => {
    const bump = () => { idle.current = Date.now(); };
    const onKey = (e: KeyboardEvent) => {
      bump();
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.defaultPrevented) return;
      if (scriptDir === 'rtl') {
        if (e.key === 'ArrowRight') prev();
        if (e.key === 'ArrowLeft') next();
        return;
      }
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('pointerdown', bump);
    window.addEventListener('keydown', onKey);
    const id = window.setInterval(() => {
      const quiet = isQuietHour();
      const hidden = document.visibilityState !== 'visible';
      const bored = Date.now() - idle.current > 45000;
      if (quiet) setTimer('quiet');
      else if (hidden) setTimer('hidden');
      else if (bored) setTimer('idle');
      else {
        setTimer('counting');
        setSeconds(s => s + 1);
      }
    }, 1000);
    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', onKey);
      window.clearInterval(id);
    };
    // next/prev close over page state; the interval only needs the latest via setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIndex, pageIndex, pages.length, scriptDir]);

  useEffect(() => {
    if (!ready || seconds === 0 || seconds % 30 !== 0) return;
    const counted = timer === 'counting';
    addSessionSeconds(profile.id, bookId, 30, counted);
    void bearerHeaders({ 'Content-Type': 'application/json' }).then(headers => fetch('/api/reads/sessions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        bookId,
        activeSeconds: 30,
        localHour: new Date().getHours(),
        counted,
        studentId: profile.id,
        dateKey: localDateKey(),
      }),
    })).then(async res => {
      const data = await res.json().catch(() => null) as { goal?: { status?: string; category?: string } } | null;
      if (data?.goal?.category === 'reading' && data.goal.status) setGoalStatus(data.goal.status);
    }).catch(() => {});
  }, [seconds, timer, ready, profile.id, bookId]);

  useEffect(() => {
    if (!book || !placed || percent < 100) return;
    const award = awardReading(profile.id, 'finish', book.id);
    if (award.granted) setFinishNote(t('reads.reader.finished', { xp: award.xp }));
  }, [book, placed, percent, profile.id, t]);

  const stopListen = () => {
    spoken.current?.abort();
    spoken.current = null;
    setNotice('');
    setListening(false);
    setSentence(-1);
    setWord(-1);
  };

  const listen = async () => {
    if (spoken.current) return stopListen();
    if (locked) return setNotice('Open an available chapter to listen.');
    if (lang !== 'en') return setNotice('Neural narration is available in English. Choose English in reading settings.');
    const parts = picture ? [spread?.text || page] : sentences;
    if (!parts.length || !parts[0].trim()) return setNotice('This page has no text to read aloud.');
    const turn = new AbortController();
    spoken.current = turn;
    setListening(true);
    const standardVoice = !isVoice(prefs.voiceURI) || prefs.voiceURI === 'Kore';
    const opening = standardVoice && pageIndex === 0 ? openingClips.filter(clip =>
      clip.key.startsWith(bookId+'-'+chapterIndex+'-')) : [];
    setNotice(opening.length ? 'Starting narration…' : 'Preparing voice… First use downloads about 112 MB.');
    const audio = new Audio();
    try {
      // Serve the exact Kokoro opening from the site and prepare the next
      // sentence while the current one plays. Never send private text out.
      const resolveClip = async (i: number) => {
        const clip = opening[i];
        if (clip?.text === parts[i]) {
          try {
            const res = await fetch('/reads-audio/'+clip.key+'.mp3', {signal:turn.signal});
            if (res.ok && res.headers.get('content-type')?.startsWith('audio/')) return await res.blob();
          } catch { if (turn.signal.aborted) return null; }
        }
        return browserVoice(parts[i], prefs.voiceURI, lang, turn.signal);
      };
      const clips: Promise<Blob | null>[] = [];
      const cache = replay.current;
      const prepare = (i: number) => {
        if (i >= parts.length || i in clips) return;
        const key = JSON.stringify([prefs.voiceURI, parts[i]]);
        const hit = cache.get(key);
        clips[i] = hit ? Promise.resolve(hit) : resolveClip(i).then(blob => {
          if (blob && !turn.signal.aborted && cache.size < 32) cache.set(key, blob);
          return blob;
        });
      };
      for (let i = 0; i < Math.max(1,opening.length); i++) prepare(i);
      for (let i = 0; i < parts.length; i++) {
        prepare(i+1);
        if (i === 0 && opening.length) prepare(opening.length);
        const blob = await clips[i];
        if (turn.signal.aborted) return;
        if (!blob) throw Error();
        const url = URL.createObjectURL(blob);
        audio.src = url;
        const count = picture ? wordsOf(parts[i]).length : 0;
        audio.ontimeupdate = () => {
          if (count && audio.duration && !turn.signal.aborted) setWord(Math.min(count-1, Math.floor(count * audio.currentTime / audio.duration)));
        };
        const cancel = () => { audio.pause(); audio.onended?.(new Event('ended')); };
        try {
          await new Promise<void>((resolve,reject) => {
            turn.signal.addEventListener('abort', cancel);
            audio.onended = () => {
              if (!turn.signal.aborted && i+1 < parts.length) {
                setSentence(-1);
                setNotice('Preparing sentence ' + (i+2) + ' of ' + parts.length + '…');
              }
              resolve();
            };
            audio.onerror = reject;
            audio.onplaying = () => { if (!turn.signal.aborted) { setSentence(i); setNotice(''); } };
            audio.play().catch(reject);
          });
        } finally {
          turn.signal.removeEventListener('abort', cancel);
          URL.revokeObjectURL(url);
        }
        if (turn.signal.aborted) return;
      }
      stopListen();
    } catch {
      if (turn.signal.aborted) return;
      stopListen();
      setNotice('Could not play this voice. Check your connection and try again.');
    }
  };

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setPanel('none'); };
    window.addEventListener('keydown', close);
    return () => { spoken.current?.abort(); window.removeEventListener('keydown', close); };
  }, []);

  const captureSelection = () => {
    const text = window.getSelection()?.toString().trim() ?? '';
    if (text && text.length < 240) setSelection(text);
  };

  const defineWord = async () => {
    const word = (selection || window.getSelection()?.toString() || '').trim().split(/\s+/)[0]?.replace(/[^a-zA-Z'-]/g, '');
    if (!word) return;
    setDefinition('…');
    try {
      const res = await fetch(`/api/reads/define?word=${encodeURIComponent(word)}`, { headers: await bearerHeaders() });
      const data = await res.json();
      setDefinition(data.definition || t('reads.reader.noDefine'));
    } catch {
      setDefinition(t('reads.reader.noDefine'));
    }
  };

  const saveHighlight = () => {
    const quote = selection.trim();
    if (!quote || !book) return;
    const note = window.prompt(t('reads.reader.notePlaceholder')) ?? '';
    addNote(profile.id, { id: `${Date.now()}`, bookId: book.id, chapterIndex, quote, note, at: Date.now() });
    setNotes(notesFor(profile.id, book.id));
    setSelection('');
  };

  const ask = async (prompt: string) => {
    if (!book || !chapter) return;
    setQuestion(prompt);
    const local = chapter.guide?.find(g => g.q === prompt);
    if (local) { setAnswer(local.a); return; }
    setAsking(true);
    setAnswer('');
    try {
      const res = await fetch('/api/reads/ask', {
        method: 'POST',
        headers: await bearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          title: book.title,
          fiction: book.form === 'fiction',
          chapterTitle: chapter.title,
          chapterText: chapter.markdown,
          question: prompt,
        }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error || t('reads.reader.askFail'));
    } catch {
      setAnswer(t('reads.reader.askFail'));
    } finally {
      setAsking(false);
    }
  };

  if (!book || !chapter) {
    return <p className="p-8 text-sm">This book is not on the shelf.</p>;
  }

  const timerLabel = timer === 'counting' ? t('reads.reader.counting')
    : timer === 'idle' ? t('reads.reader.idle')
    : timer === 'hidden' ? t('reads.reader.hidden')
    : t('reads.reader.quiet');

  const blocks = page.split(/\n{2,}/).map(block => {
    const prose = proseForSpeech(block).trim();
    return prose ? sentencesOf(prose) : [];
  });
  const sentences = blocks.flat();
  let sentenceIndex = 0;
  const highlighted = notes.some(n => page.includes(n.quote));

  return (
    <div className="reader-page min-h-screen" dir={scriptDir} style={{ background: theme.bg, color: theme.fg }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500&display=swap" />
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-1 px-2 py-2 sm:gap-2 sm:px-6 sm:py-3" style={{ background: theme.bg }}>
        <button type="button" onClick={() => router.push(`/reads/book/${book.id}`)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" aria-label={t('reads.nav.home')}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-[13px] font-semibold">{savedEdition ? edition?.title : book.title}</p>
          <p className="truncate text-[11px]" style={{ color: theme.muted }}>{readingTitle}</p>
        </div>
        <span className="hidden text-[12px] font-semibold sm:inline" aria-live="polite">{timerLabel} · {formatClock(seconds)}{goalStatus ? ` · ${t('reads.reader.goal', { status: goalStatus })}` : ''}</span>
        <div className="ml-auto flex shrink-0 items-center">
          <Tool label={t('reads.reader.contents')} onClick={() => setPanel(panel === 'contents' ? 'none' : 'contents')}><List className="h-5 w-5" /></Tool>
          <Tool label={t('reads.reader.font')} onClick={() => setPanel(panel === 'type' ? 'none' : 'type')}><Type className="h-5 w-5" /></Tool>
          <Tool label={listening ? t('reads.reader.stop') : t('reads.reader.listen')} onClick={listen}><Headphones className="h-5 w-5" /></Tool>
          <Tool label={t('reads.reader.ask')} onClick={() => setPanel(panel === 'ask' ? 'none' : 'ask')}><MessageCircle className="h-5 w-5" /></Tool>
        </div>
      </header>
      {notice && <div role="status" style={{background:theme.paper}} className="fixed inset-x-3 bottom-24 z-20 mx-auto max-w-fit rounded-xl px-4 py-2 text-center text-sm shadow-md">{notice} <button onClick={stopListen} className="underline">{listening ? 'Cancel' : 'Dismiss'}</button></div>}
      <div className="h-1 bg-black/5" aria-hidden>
        <div className="h-full bg-[var(--ps-cyan)]" style={{ width: `${Math.min(100, percent)}%` }} />
      </div>

      <div className={`mx-auto grid max-w-6xl gap-6 px-4 pb-28 lg:px-6 ${panel==='none'?'grid-cols-1':'lg:grid-cols-[minmax(0,1fr)_280px]'}`}>
        {machine && (
          <div className="col-span-full">
            <ContentLanguageBar status={chapterTranslation.status} showOriginal={chapterTranslation.showOriginal} notice={chapterTranslation.notice} onToggle={chapterTranslation.toggle} />
          </div>
        )}
        <article
          key={`${chapterIndex}-${pageIndex}`}
          className="mx-auto w-full"
          style={{
            maxWidth: prefs.dyslexia ? '38rem' : '40rem',
            animation: `${dir > 0 ? 'reads-next' : 'reads-prev'} 280ms ease`,
          }}
          onMouseUp={captureSelection}
          onTouchStart={e => { swipe.current = e.touches.length === 1 ? {x:e.touches[0].clientX,y:e.touches[0].clientY} : null; }}
          onTouchEnd={e => {
            if (swipe.current == null) return;
            const start = swipe.current;
            swipe.current = null;
            const touch = e.changedTouches[0];
            if (!touch || window.getSelection()?.toString()) return;
            const dx = (touch.clientX - start.x) * (scriptDir === 'rtl' ? -1 : 1);
            if (Math.abs(dx) < 1.6 * Math.abs(touch.clientY - start.y)) return;
            if (dx < -48) next();
            else if (dx > 48) prev();
            swipe.current = null;
          }}
          aria-label={chapter.title}
        >
          {savedEdition && edition && (
            <p className="mb-4 text-[12px] font-semibold" style={{ color: theme.muted }}>
              {edition.status === 'approved' ? t('reads.detail.versionApproved') : t('reads.detail.versionReview')}
              {edition.stale ? ` · ${t('reads.detail.versionStale')}` : ''}
            </p>
          )}
          {picture && !locked && spread ? (
            <div className="space-y-6" data-picture-book>
              {spread.image ? (
                <figure className="overflow-hidden rounded-[2rem] bg-black/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={spread.image.src} alt={spread.image.alt} className="max-h-[68vh] w-full object-contain" />
                </figure>
              ) : (
                <div className="grid min-h-[40vh] place-items-center rounded-[2rem] border border-dashed px-6 text-center text-sm" style={{ borderColor: theme.muted }}>
                  This page is waiting for its illustration.
                </div>
              )}
              <p
                className="text-center"
                style={{
                  fontFamily: readerFontFamily(readerTypeface(prefs)),
                  fontSize: Math.max(prefs.font, 22),
                  lineHeight: readerTypeface(prefs) === 'dyslexia' ? Math.max(prefs.spacing, 1.85) : prefs.spacing,
                  letterSpacing: readerTypeface(prefs) === 'dyslexia' ? '0.02em' : undefined,
                }}
              >
                {wordsOf(spread.text).map((token, index) => (
                  <span key={`${index}-${token}`} className={listening && index === word ? 'rounded bg-[var(--ps-cyan-soft)] px-0.5 text-[var(--ps-cyan-text)]' : ''}>{token} </span>
                ))}
              </p>
            </div>
          ) : locked ? (
            <div className="rounded-3xl border p-8" style={{ borderColor: theme.muted }}>
              <h2 className="font-heading text-[32px]">{chapter.title}</h2>
              <p className="mt-4 leading-relaxed">{t('reads.reader.locked')}</p>
              <Link href={`/reads/book/${book.id}`} className="mt-6 inline-flex h-11 items-center rounded-full bg-foreground px-5 text-sm font-semibold text-background">
                {t('reads.reader.lockedCta')}
              </Link>
            </div>
          ) : (
            <>
              <h2 className="font-heading text-[34px] leading-tight tracking-[-0.03em]">{readingTitle}</h2>
              <div
                className="mt-6"
                style={{
                  fontFamily: readerFontFamily(readerTypeface(prefs)),
                  fontSize: prefs.font,
                  lineHeight: readerTypeface(prefs) === 'dyslexia' ? Math.max(prefs.spacing, 1.85) : prefs.spacing,
                  letterSpacing: readerTypeface(prefs) === 'dyslexia' ? '0.02em' : undefined,
                }}
              >
                {listening && !picture ? page.split(/\n{2,}/).map((block, b) => {
                  const first = sentenceIndex;
                  sentenceIndex += blocks[b].length;
                  return sentence >= first && sentence < sentenceIndex && !/^(?:[|#!*]|- )/.test(block.trim())
                    ? <p key={b} className="mb-[1em]">{blocks[b].map((s, i) => (
                      <span key={i} style={first+i === sentence ? { background: 'var(--ps-cyan-soft)', color: 'var(--ps-cyan-text)' } : undefined}>{s} </span>
                    ))}</p>
                    : <ChapterProse key={b} markdown={block} quotes={notes.map(n => n.quote)} />;
                }) : (
                  <ChapterProse markdown={page} quotes={notes.map(n => n.quote)} />
                )}
              </div>
              {selection && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={saveHighlight} className="inline-flex h-10 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold" style={{ borderColor: theme.muted }}>
                    <Highlighter className="h-4 w-4" /> {t('reads.reader.highlight')}
                  </button>
                  <button type="button" onClick={defineWord} className="inline-flex h-10 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold" style={{ borderColor: theme.muted }}>
                    {t('reads.reader.define')}
                  </button>
                </div>
              )}
              {definition && <p className="mt-3 text-sm leading-relaxed" role="status">{definition}</p>}
              {pageIndex === pages.length - 1 && upNext.length > 0 && (
                <section className="mt-10">
                  <h3 className="font-heading text-[26px]">{t('reads.reader.upNext')}</h3>
                  <ul className="mt-3 space-y-2">
                    {upNext.map(item => (
                      <li key={item.id}>
                        <Link href={item.href} className="text-[15px] font-semibold underline-offset-2 hover:underline">{item.title}</Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {pageIndex === pages.length - 1 && chapter.quiz && chapter.quiz.length > 0 && (
                <section className="mt-10 rounded-3xl p-5" style={{ background: theme.paper }} aria-label={t('reads.reader.quiz')}>
                  <h3 className="font-heading text-[26px]">{t('reads.reader.quiz')}</h3>
                  <p className="mt-1 text-sm" style={{ color: theme.muted }}>{t('reads.reader.quizLead')}</p>
                  <ol className="mt-4 space-y-4">
                    {chapter.quiz.map((q, qi) => (
                      <li key={q.question}>
                        <p className="font-semibold">{q.question}</p>
                        <div className="mt-2 grid gap-2">
                          {q.options.map(option => {
                            const picked = quizPick[qi] === option;
                            const right = picked && option === q.answer;
                            const wrong = picked && option !== q.answer;
                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() => setQuizPick(s => ({ ...s, [qi]: option }))}
                                className="rounded-xl border px-3 py-2 text-left text-sm"
                                style={{ borderColor: right ? '#1F7A4D' : wrong ? '#096ab7' : theme.muted }}
                              >
                                {option}
                              </button>
                            );
                          })}
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          )}
          <p className="mt-8 text-[12px]" style={{ color: theme.muted }}>
            {t('reads.reader.page', { page: pageIndex + 1, pages: pages.length })}
            {highlighted ? '' : ''} · {t('reads.reader.saved')}
          </p>
          <div className="mt-3 h-1 overflow-hidden rounded-full" style={{ background: theme.paper }} aria-label={t('reads.reader.progress')}>
            <div className="h-full bg-[var(--ps-cyan)]" style={{ width: `${percent}%` }} />
          </div>
          {finishNote && <p className="mt-3 text-sm font-semibold" role="status">{finishNote}</p>}
          {percent >= 100 && book && (
            <p className="mt-2 text-sm" style={{ color: theme.muted }}>
              {suggestWinPost({ kind: 'finish', title: book.title, audience: discussionSpace(book).audience }).body}
            </p>
          )}
        </article>

        {panel !== 'none' && (
          <aside className="rounded-3xl p-4 lg:sticky lg:top-20 lg:self-start" style={{ background: theme.paper }}>
            <button type="button" onClick={() => setPanel('none')} className="mb-3 block min-h-10 w-full text-end text-sm font-semibold">Close ×</button>
            {panel === 'type' && (
              <TypePanel prefs={prefs} onChange={nextPrefs => { if (nextPrefs.voiceURI !== prefs.voiceURI) stopListen(); setPrefs(nextPrefs); saveReaderPrefs(nextPrefs); }} book={book} lang={lang} onLang={code => { stopListen(); setLang(code); saveReaderPrefs({ ...prefs, lang: code }); }} />
            )}
            {panel === 'contents' && (
              <ol className="space-y-2">
                {chapters.map((c, i) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => go(i, 0, i > chapterIndex ? 1 : -1)} className="w-full rounded-xl px-3 py-2 text-left text-sm font-semibold" style={{ background: i === chapterIndex ? theme.bg : 'transparent' }}>
                      {i + 1}. {c.title}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {panel === 'notes' && (
              <ul className="space-y-3 text-sm">
                {notes.length === 0 && <li style={{ color: theme.muted }}>{t('reads.reader.notes')}</li>}
                {notes.map(n => (
                  <li key={n.id} className="rounded-xl p-3" style={{ background: theme.bg }}>
                    <p className="font-semibold">“{n.quote}”</p>
                    {n.note && <p className="mt-1">{n.note}</p>}
                  </li>
                ))}
              </ul>
            )}
            {panel === 'ask' && (
              <div>
                <p className="text-sm leading-relaxed">{t('reads.reader.askLead')}</p>
                <div className="mt-3 grid gap-2">
                  {(chapter.guide ?? []).map(g => (
                    <button key={g.q} type="button" onClick={() => ask(g.q)} className="rounded-xl border px-3 py-2 text-left text-sm" style={{ borderColor: theme.muted }}>{g.q}</button>
                  ))}
                </div>
                <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (question.trim()) void ask(question); }}>
                  <input value={question} onChange={e => setQuestion(e.target.value)} placeholder={t('reads.reader.askPlaceholder')} className="h-11 flex-1 rounded-full border bg-transparent px-3 text-sm" style={{ borderColor: theme.muted }} />
                  <button type="submit" className="h-11 rounded-full bg-foreground px-4 text-sm font-semibold text-background" disabled={asking}>{t('reads.reader.askSend')}</button>
                </form>
                {answer && <p className="mt-3 text-sm leading-relaxed" role="status">{answer}</p>}
              </div>
            )}
          </aside>
        )}
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t px-3 py-3 sm:px-6" style={{ background: theme.bg, borderColor: theme.paper }}>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <button type="button" onClick={prev} className="h-12 rounded-full px-4 text-sm font-semibold" aria-label={t('reads.reader.prev')}>{t('reads.reader.prev')}</button>
          <div className="flex items-center gap-1">
            <Tool label={marked ? t('reads.reader.bookmarked') : t('reads.reader.bookmark')} onClick={() => book && setMarks(toggleBookmark(profile.id, { bookId: book.id, chapterIndex, pageIndex }))}>
              <Bookmark className="h-5 w-5" fill={marked ? 'currentColor' : 'none'} />
            </Tool>
            <Tool label={t('reads.reader.notes')} onClick={() => setPanel(panel === 'notes' ? 'none' : 'notes')}><Highlighter className="h-5 w-5" /></Tool>
            <Tool label={listening ? t('reads.reader.stop') : t('reads.reader.listen')} onClick={listen}>
              {listening ? <Pause className="h-5 w-5" /> : <Headphones className="h-5 w-5" />}
            </Tool>
          </div>
          <button type="button" onClick={next} className="h-12 rounded-full px-4 text-sm font-semibold" aria-label={t('reads.reader.next')}>{t('reads.reader.next')}</button>
        </div>
        <p className="sr-only">{QUIET_LABEL}</p>
      </footer>
      <style>{`@keyframes reads-next { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } } @keyframes reads-prev { from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: none; } }`}</style>
    </div>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid h-11 w-11 place-items-center rounded-full">
      {children}
    </button>
  );
}

function TypePanel({
  prefs, onChange, book, lang, onLang,
}: {
  prefs: ReaderPrefs;
  onChange: (p: ReaderPrefs) => void;
  book: Book;
  lang: string;
  onLang: (code: string) => void;
}) {
  const t = useReadsT();
  return (
    <div className="space-y-4 text-sm">
      <div className="flex gap-2">
        {([
          ['light', 'reads.reader.light'],
          ['sepia', 'reads.reader.sepia'],
          ['dark', 'reads.reader.dark'],
        ] as const).map(([theme, key]) => (
          <button key={theme} type="button" aria-pressed={prefs.theme === theme} onClick={() => onChange({ ...prefs, theme })} className="h-10 flex-1 rounded-full border font-semibold" style={{ borderColor: 'currentColor' }}>
            {t(key)}
          </button>
        ))}
      </div>
      <div>
        <p className="mb-2 font-semibold">{t('reads.reader.typeface')}</p>
        <div className="flex gap-2">
          {([
            ['serif', 'reads.reader.serif'],
            ['sans', 'reads.reader.sans'],
            ['dyslexia', 'reads.reader.dyslexia'],
          ] as const).map(([typeface, key]) => (
            <button
              key={typeface}
              type="button"
              aria-pressed={readerTypeface(prefs) === typeface}
              onClick={() => onChange({ ...prefs, typeface: typeface as ReaderTypeface, dyslexia: typeface === 'dyslexia' })}
              className="h-10 flex-1 rounded-full border px-2 text-xs font-semibold"
              style={{ fontFamily: readerFontFamily(typeface), borderColor: readerTypeface(prefs) === typeface ? 'currentColor' : undefined }}
            >
              {t(key)}
            </button>
          ))}
        </div>
      </div>
      <label className="block">{t('reads.reader.font')}
        <input type="range" min={16} max={32} value={prefs.font} onChange={e => onChange({ ...prefs, font: Number(e.target.value) })} className="mt-2 w-full" />
      </label>
      <label className="block">{t('reads.reader.spacing')}
        <input type="range" min={1.45} max={2.2} step={0.05} value={prefs.spacing} onChange={e => onChange({ ...prefs, spacing: Number(e.target.value) })} className="mt-2 w-full" />
      </label>
      <label className="block font-semibold">Voice
        <select
          value={isVoice(prefs.voiceURI) ? prefs.voiceURI : 'Kore'}
          onChange={event => onChange({ ...prefs, voiceURI: event.target.value || undefined })}
          className="mt-2 h-10 w-full rounded-xl border bg-transparent px-2 font-normal"
        >
          {Object.entries(narrators).map(([key, v]) => (
            <option key={key} value={key}>{v.voice.split('_')[1].replace(/^./, c => c.toUpperCase())} · {v.voice.startsWith('b') ? 'UK' : 'US'}</option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-normal">English narration runs on this device with Kokoro. First download is about 112 MB.</span>
      </label>
      <div>
        <p className="mb-2 inline-flex items-center gap-1 font-semibold"><Languages className="h-4 w-4" /> {t('reads.detail.languages')}</p>
        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {LANGUAGES.map(language => (
            <button key={language.code} type="button" onClick={() => onLang(language.code)} aria-pressed={lang === language.code} className="rounded-full border px-3 py-1">
              {language.label}
            </button>
          ))}
        </div>
        <p className="text-xs font-normal">English is the original. Other languages are translated when you open a chapter.</p>
      </div>
    </div>
  );
}

function formatClock(total: number) {
  const m = Math.floor(total / 60).toString().padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
