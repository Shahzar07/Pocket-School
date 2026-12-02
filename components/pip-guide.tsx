'use client';

/**
 * Pip — the in-app onboarding guide.
 *
 * Spotlights real elements rather than showing screenshots: it navigates to the
 * step's route, waits for `[data-tour="…"]` to exist, then cuts a hole in a dim
 * overlay around it. A step whose target never appears is skipped instead of
 * leaving people staring at an arrow pointing nowhere.
 *
 * The ask box sends a typed question to /api/ai/tour, which picks and orders
 * steps from the real catalogue — so a generated walkthrough can never point at
 * a screen that does not exist.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, ArrowLeft, Compass, Loader2, Send } from 'lucide-react';
import { COOKIE_CONSENT_EVENT, tourWaitsForCookieConsent } from '@/components/cookie-consent';
import { CloseControl, useLayerDismiss } from '@/components/ui/close-control';
import { placePipCard } from '@/lib/pip-card';
import {
  defaultTour, getStep, matchSteps, type TourRole, type TourStep,
} from '@/lib/tour-steps';

const SEEN_KEY = 'poket-pip-onboarded';

/** One spring for the spotlight, so the dim and the ring move as one piece. */
const SPOTLIGHT_SPRING = { type: 'spring', stiffness: 420, damping: 38, mass: 0.7 } as const;

/* ── The character ─────────────────────────────────────────────── */

/**
 * Pip, drawn inline so it needs no asset, scales cleanly and can react.
 * `mood` drives the eyes and mouth; `size` keeps one drawing usable as both a
 * 40px button and a 96px guide.
 */
export function PipCharacter({
  size = 72, mood = 'happy', className = '',
}: { size?: number; mood?: 'happy' | 'thinking' | 'waving'; className?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 120 120" className={className}
      role="img" aria-label="Pip, your guide"
    >
      <defs>
        <linearGradient id="pip-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5B8DEF" />
          <stop offset="55%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="#1E6A83" />
        </linearGradient>
        <radialGradient id="pip-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* antenna */}
      <line x1="60" y1="24" x2="60" y2="12" stroke="#1E6A83" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="9" r="6" fill="#3FE0D0">
        <animate attributeName="r" values="6;7;6" dur="2s" repeatCount="indefinite" />
      </circle>

      {/* body */}
      <rect x="18" y="24" width="84" height="74" rx="26" fill="url(#pip-body)" />
      <rect x="18" y="24" width="84" height="74" rx="26" fill="url(#pip-glow)" />

      {/* face plate */}
      <rect x="30" y="38" width="60" height="40" rx="18" fill="#203337" opacity="0.92" />

      {/* eyes */}
      {mood === 'thinking' ? (
        <>
          <rect x="41" y="55" width="12" height="4" rx="2" fill="#7FD7FF" />
          <rect x="67" y="55" width="12" height="4" rx="2" fill="#7FD7FF" />
        </>
      ) : (
        <>
          <circle cx="47" cy="56" r="6" fill="#7FD7FF">
            <animate attributeName="ry" values="6;6;0.6;6;6" dur="4.5s" repeatCount="indefinite" />
          </circle>
          <circle cx="73" cy="56" r="6" fill="#7FD7FF">
            <animate attributeName="ry" values="6;6;0.6;6;6" dur="4.5s" repeatCount="indefinite" />
          </circle>
        </>
      )}

      {/* mouth */}
      {mood === 'thinking' ? (
        <circle cx="60" cy="69" r="3" fill="#7FD7FF" opacity="0.85" />
      ) : (
        <path d="M52 67 Q60 74 68 67" stroke="#7FD7FF" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}

      {/* cheeks */}
      <circle cx="36" cy="66" r="4" fill="#3FE0D0" opacity="0.5" />
      <circle cx="84" cy="66" r="4" fill="#3FE0D0" opacity="0.5" />

      {/* arms */}
      <rect x="6" y="52" width="12" height="26" rx="6" fill="var(--primary)" />
      {mood === 'waving' ? (
        <g style={{ transformOrigin: '108px 58px' }}>
          <rect x="102" y="40" width="12" height="26" rx="6" fill="#1E6A83">
            <animateTransform attributeName="transform" type="rotate"
              values="0 108 58; -22 108 58; 0 108 58" dur="1.4s" repeatCount="indefinite" />
          </rect>
        </g>
      ) : (
        <rect x="102" y="52" width="12" height="26" rx="6" fill="#1E6A83" />
      )}

      {/* feet */}
      <rect x="34" y="96" width="20" height="10" rx="5" fill="#203337" opacity="0.8" />
      <rect x="66" y="96" width="20" height="10" rx="5" fill="#203337" opacity="0.8" />
    </svg>
  );
}

/* ── Spotlight geometry ────────────────────────────────────────── */

interface Rect { top: number; left: number; width: number; height: number }

const PAD = 10;

function rectOf(selector: string): Rect | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    top: Math.max(0, r.top - PAD),
    left: Math.max(0, r.left - PAD),
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}

/**
 * Wait for an element to appear.
 *
 * Uses MutationObserver rather than a requestAnimationFrame poll: the poll ran
 * a DOM query every frame for up to 2.5 seconds, which competed with the
 * spotlight's own animation and made the tour feel stuttery. This wakes only
 * when the DOM actually changes, and resolves the instant the target exists.
 */
function waitForTarget(selector: string, timeout = 3000): Promise<Rect | null> {
  return new Promise(resolve => {
    const immediate = rectOf(selector);
    if (immediate) return resolve(immediate);

    let settled = false;
    const finish = (r: Rect | null) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearTimeout(timer);
      resolve(r);
    };
    const observer = new MutationObserver(() => {
      const r = rectOf(selector);
      if (r) finish(r);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(() => finish(rectOf(selector)), timeout);
  });
}

/* ── The guide ─────────────────────────────────────────────────── */

export function PipGuide({ role, compact = false, variant = 'pill' }: { role: TourRole; compact?: boolean; variant?: 'pill' | 'row' }) {
  const router = useRouter();
  const pathname = usePathname();

  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [moving, setMoving] = useState(false);

  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState('');
  const [intro, setIntro] = useState<string | null>(null);

  const cancelled = useRef(false);

  const step = steps[index];

  /* First-run: offer the tour once consent is settled, so it does not cover the cookie bar. */
  useEffect(() => {
    let seen = true;
    try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch { /* private mode */ }
    if (seen) return;
    let cancel = false;
    let timer = 0;
    const begin = () => {
      if (cancel || tourWaitsForCookieConsent()) return;
      // Not over the AI workspace: someone who opens ET AI wants to type, and
      // the dimmed tour layer blocked the message box. It starts on the next
      // dashboard page instead.
      if (window.location.pathname.startsWith('/dashboard/studio')) return;
      timer = window.setTimeout(() => { startTour(defaultTour(role)); }, 400);
    };
    begin();
    window.addEventListener(COOKIE_CONSENT_EVENT, begin);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
      window.removeEventListener(COOKIE_CONSENT_EVENT, begin);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const markSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ } };

  const startTour = useCallback((list: TourStep[], introText?: string) => {
    if (!list.length) return;
    cancelled.current = false;
    setSteps(list);
    setIndex(0);
    setIntro(introText ?? null);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    cancelled.current = true;
    setOpen(false);
    setRect(null);
    setAsking(false);
    setIntro(null);
    markSeen();
  }, []);
  useLayerDismiss(open, close);

  /* Move to the current step: navigate, wait, spotlight. */
  useEffect(() => {
    if (!open || !step) return;
    let stale = false;
    setMoving(true);

    (async () => {
      if (step.route && pathname !== step.route) {
        router.push(step.route);
        // Short yield so the router commits; waitForTarget below then resolves
        // as soon as the element lands rather than after a fixed delay.
        await new Promise(r => setTimeout(r, 120));
      }
      if (stale || cancelled.current) return;

      if (!step.target) { setRect(null); setMoving(false); return; }

      const found = await waitForTarget(`[data-tour="${step.target}"]`);
      if (stale || cancelled.current) return;

      if (!found) {
        // Target absent for this role or plan — skip rather than point at nothing.
        setMoving(false);
        setIndex(i => (i + 1 < steps.length ? i + 1 : i));
        return;
      }
      // Only scroll when the target is actually out of view. Scrolling an
      // already-visible element moved the page under the spotlight for no
      // reason, which read as the tour jumping around.
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      const box = el?.getBoundingClientRect();
      const offscreen = !box || box.top < 72 || box.bottom > window.innerHeight - 72;
      if (el && offscreen) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // Let the scroll settle before measuring, or the cutout lands where
        // the element used to be.
        await new Promise(r => setTimeout(r, 320));
        if (stale || cancelled.current) return;
      }
      setRect(rectOf(`[data-tour="${step.target}"]`) ?? found);
      setMoving(false);
    })();

    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, step?.id]);

  /* Keep the cutout glued to the element while things move. */
  useEffect(() => {
    if (!open || !step?.target) return;
    // Coalesce to one update per frame. Firing setRect on every scroll and
    // resize event re-rendered the overlay dozens of times a second, which is
    // what made the spotlight judder while the page settled.
    let frame = 0;
    const sync = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setRect(rectOf(`[data-tour="${step.target}"]`));
      });
    };
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', sync, true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync, true);
    };
  }, [open, step?.target]);

  /* Keyboard: Escape closes, arrows move. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (asking) return;
      if (e.key === 'ArrowRight') setIndex(i => Math.min(i + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setIndex(i => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, steps.length, asking, close]);

  const ask = async () => {
    const q = question.trim();
    if (!q) return;
    setAsking(true);
    try {
      const res = await fetch('/api/ai/tour', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, role }),
      });
      const data = await res.json().catch(() => ({}));
      const planned = (Array.isArray(data.steps) ? data.steps : [])
        .map((s: { id: string; note?: string }) => ({ step: getStep(s.id), note: s.note }))
        .filter((x: { step?: TourStep }) => !!x.step) as { step: TourStep; note?: string }[];

      const list = planned.length ? planned.map(p => p.step) : matchSteps(q, role);
      setNotes(Object.fromEntries(planned.filter(p => p.note).map(p => [p.step.id, p.note!])));
      setQuestion('');
      startTour(list, typeof data.intro === 'string' ? data.intro : undefined);
    } catch {
      // Never leave the ask box spinning — fall back to keyword matching.
      setNotes({});
      startTour(matchSteps(q, role));
      setQuestion('');
    } finally {
      setAsking(false);
    }
  };

  /* Card position: inside the viewport, above the lesson docks. No translate. */
  const cardStyle = useMemo((): React.CSSProperties => {
    if (typeof window === 'undefined') return { top: 16, left: 16, width: 320, maxHeight: 480 };
    const dock = ['--ps-lesson-dock', '--ps-quiz-dock'].reduce((sum, name) => {
      const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);
    const box = placePipCard({
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      rect,
      dockBottom: dock,
    });
    return { top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight };
  }, [rect]);

  const isLast = index >= steps.length - 1;

  return (
    <>
      {variant === 'row' ? (
        <button
          type="button"
          onClick={() => {
            if (open) { close(); return; }
            if (tourWaitsForCookieConsent()) return;
            startTour(defaultTour(role));
          }}
          data-tour="pip-trigger"
          data-pip-launcher=""
          title={compact ? 'Take the tour' : undefined}
          aria-label="Open the guided tour"
          className={`flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-[var(--g-100)] hover:text-foreground ${compact ? 'justify-center px-0' : ''}`}
        >
          <Compass className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
          {compact ? <span className="sr-only">Take the tour</span> : 'Take the tour'}
        </button>
      ) : (
      <button
        onClick={() => {
          if (open) { close(); return; }
          if (tourWaitsForCookieConsent()) return;
          startTour(defaultTour(role));
        }}
        data-tour="pip-trigger"
        data-pip-launcher=""
        title="Show me around"
        aria-label="Open the guided tour"
        className="relative flex h-8 items-center gap-2 rounded-lg border border-border bg-card pl-1 pr-2.5 transition-colors hover:bg-muted"
      >
        <PipCharacter size={24} mood="waving" />
        <span className={compact ? 'sr-only' : 'text-xs font-medium text-foreground hidden @min-[1300px]/header:inline'}>Show me around</span>
      </button>
      )}

      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90]"
            data-pip-layer=""
          >
            {/* Dim with a cutout. Four panels rather than an SVG mask so the
                hole stays crisp and the element underneath stays clickable. */}
            {rect ? (
              <>
                {/* Dim with a cutout. Four panels rather than an SVG mask so the
                    hole stays crisp and the element underneath stays clickable.
                    Each panel animates with the same spring as the ring, so the
                    dim and the highlight move together instead of tearing. */}
                {([
                  { key: 't', style: { top: 0, left: 0, right: 0, height: rect.top } },
                  { key: 'l', style: { top: rect.top, left: 0, width: rect.left, height: rect.height } },
                  { key: 'r', style: { top: rect.top, left: rect.left + rect.width, right: 0, height: rect.height } },
                  { key: 'b', style: { top: rect.top + rect.height, left: 0, right: 0, bottom: 0 } },
                ] as const).map(panel => (
                  <motion.div
                    key={panel.key}
                    className="absolute bg-background/60 backdrop-blur-[1px]"
                    style={panel.style}
                    animate={panel.style}
                    transition={SPOTLIGHT_SPRING}
                    onClick={close}
                  />
                ))}
                <motion.div
                  className="absolute rounded-xl pointer-events-none ring-2 ring-primary"
                  initial={false}
                  animate={{
                    top: rect.top, left: rect.left,
                    width: rect.width, height: rect.height,
                  }}
                  transition={SPOTLIGHT_SPRING}
                  style={{ boxShadow: '0 0 0 4px rgba(30,106,131,0.18)' }}
                />
              </>
            ) : (
              <div className="absolute inset-0 bg-background/70 backdrop-blur-[2px]" onClick={close} />
            )}

            {/* The card */}
            <motion.div
              key={step?.id ?? 'ask'}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="absolute bg-card border border-border rounded-3xl shadow-2xl overflow-y-auto"
              data-pip-card=""
              style={cardStyle}
            >
              {/* header */}
              <div className="flex items-start gap-3 p-5 pb-3 bg-primary">
                <div className="shrink-0 -mt-1">
                  <PipCharacter size={56} mood={moving || asking ? 'thinking' : 'happy'} />
                </div>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-[12px] font-medium text-primary">
                    Pip · your guide
                  </p>
                  <h3 className="font-heading text-lg text-foreground leading-snug mt-0.5">
                    {step?.title ?? 'What would you like to know?'}
                  </h3>
                </div>
                <CloseControl onClose={close} className="-mt-1 -me-1" />
              </div>

              <div className="px-5 pb-4">
                {intro && index === 0 && (
                  <p className="text-xs text-primary font-semibold mb-2">{intro}</p>
                )}
                <p className="text-sm text-foreground/80 leading-relaxed">
                  {(step && notes[step.id]) || step?.body}
                </p>

                {/* Ask box */}
                <div className="mt-4 flex items-center gap-2">
                  <input
                    value={question}
                    onChange={e => setQuestion(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ask(); } }}
                    placeholder="Ask me anything — e.g. how do I add a course?"
                    aria-label="Ask Pip what you want to learn"
                    disabled={asking}
                    className="flex-1 min-w-0 h-9 rounded-full border border-border bg-background px-3.5 text-xs outline-none focus:border-primary disabled:opacity-60"
                  />
                  <button
                    onClick={ask} disabled={asking || !question.trim()}
                    aria-label="Build my walkthrough"
                    className="shrink-0 w-9 h-9 grid place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
                  >
                    {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* footer */}
              <div className="flex items-center gap-2 px-5 py-3 border-t border-border bg-muted/30">
                <div className="flex items-center gap-1.5 flex-1">
                  {steps.map((s, i) => (
                    <span key={s.id}
                      className={`h-1.5 rounded-full transition-all ${
                        i === index ? 'w-5 bg-primary' : i < index ? 'w-1.5 bg-primary/40' : 'w-1.5 bg-border'
                      }`} />
                  ))}
                </div>

                {index > 0 && (
                  <button onClick={() => setIndex(i => Math.max(0, i - 1))}
                    className="w-8 h-8 grid place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                    aria-label="Previous step">
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}

                {isLast ? (
                  <button onClick={close}
                    className="h-9 px-4 rounded-full text-xs font-semibold bg-foreground text-background">
                    Got it
                  </button>
                ) : (
                  <button onClick={() => setIndex(i => i + 1)} disabled={moving}
                    className="h-9 px-4 rounded-full text-xs font-semibold bg-primary text-primary-foreground flex items-center gap-1.5 disabled:opacity-60">
                    {moving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <>Next <ArrowRight className="w-3.5 h-3.5" /></>}
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </>
  );
}
