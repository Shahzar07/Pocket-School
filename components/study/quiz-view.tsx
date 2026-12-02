'use client';

import { useCallback, useMemo, useState } from 'react';
import { FlowNav } from '@/components/flow/flow-nav';
import { FlowTrail } from '@/components/flow/flow-trail';
import { useFlowKeys } from '@/components/flow/use-flow-keys';
import { flowCopy } from '@/lib/flow/copy';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, XCircle, ArrowRight, RotateCcw } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';
import { ContentLanguageBar } from '@/components/content-language-bar';
import { useQuizCopy } from '@/hooks/use-quiz-copy';
import { useContentTranslation } from '@/hooks/use-content-translation';
import { parseTrueFalseTranslation, trueFalsePayload } from '@/lib/i18n/quiz-translation';
import { correctIndex } from '@/lib/quiz-answer';
import type { QuizQuestion, TrueFalseItem } from '@/lib/study/types';

/** One question at a time, instant feedback with the reason, score at the end. */
export function QuizView({ questions, onComplete }: { questions: QuizQuestion[]; onComplete: (score: number) => void }) {
  const { i18n } = useTranslation();
  const { display, translation } = useQuizCopy('study-quiz', questions, i18n.language);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = display[i] ?? questions[i];
  const source = questions[i];
  const answerIdx = source ? correctIndex(source.options, source.answer) : -1;

  const next = () => {
    if (picked === null) return;
    if (i + 1 >= questions.length) {
      setFinished(true);
      onComplete(Math.round((right / questions.length) * 100));
    } else { setI(i + 1); setPicked(null); }
  };
  const previous = () => {
    if (i === 0) return;
    setI(i - 1);
    setPicked(null);
  };
  const jump = useCallback((nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= questions.length) return;
    setI(nextIndex);
    setPicked(null);
  }, [questions.length]);
  useFlowKeys(i, questions.length, jump, !finished);

  if (finished) {
    const pct = Math.round((right / questions.length) * 100);
    return (
      <div className="text-center py-8">
        <p className="text-4xl mb-2">{pct >= 80 ? '🏆' : pct >= 50 ? '💪' : '📚'}</p>
        <p className="font-heading text-2xl text-foreground">{right} / {questions.length} correct</p>
        <p className="text-sm text-muted-foreground mt-1">{pct >= 80 ? 'Strong — this topic is close to mastered.' : pct >= 50 ? 'Getting there. Review the ones you missed, then try harder questions.' : 'Worth another pass at the lesson before re-trying.'}</p>
        <button onClick={() => { setI(0); setPicked(null); setRight(0); setFinished(false); }} className="mt-5 h-10 px-4 rounded-full border border-border text-sm font-semibold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" /> Retry</button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto" dir={translation.dir} data-flow-capture="quiz" data-quiz-flow="1">
      <ContentLanguageBar status={translation.status} showOriginal={translation.showOriginal} notice={translation.notice} onToggle={translation.toggle} />
      <FlowTrail
        steps={questions.map((_, step) => ({ id: String(step), label: String(step + 1) }))}
        currentId={String(i)}
        allowAhead
        onSelect={(id) => jump(Number(id))}
        label={flowCopy.question}
      />
      <div className="flex items-center justify-between text-[12px] text-muted-foreground mb-3">
        <span className="tabular-nums">Question {i + 1} of {questions.length}</span>
        <span className="tabular-nums">{right} correct</span>
      </div>
      <div className="flex gap-1 mb-5">{questions.map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded-full ${k < i ? 'bg-primary' : k === i ? 'bg-primary/40' : 'bg-muted'}`} />)}</div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
          <div className="text-[17px] font-medium text-foreground leading-relaxed mb-4 [&_p]:my-1"><MathMarkdown>{q.question}</MathMarkdown></div>
          <div className="space-y-2">
            {q.options.map((o, k) => {
              const state = picked === null ? 'idle' : k === answerIdx ? 'right' : k === picked ? 'wrong' : 'dim';
              return (
                <button key={k} type="button" disabled={picked !== null} aria-pressed={picked === k}
                  onClick={() => { setPicked(k); if (k === answerIdx) setRight(r => r + 1); }}
                  className={`w-full text-start min-h-12 rounded-2xl border px-4 py-3 text-[15px] flex items-center gap-3 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    state === 'right' ? 'border-success/40 bg-success/15 text-success'
                    : state === 'wrong' ? 'border-[var(--ps-cyan-border)] bg-[var(--ps-tile-wash)] text-[var(--ps-tile-ink)]'
                    : state === 'dim' ? 'border-border opacity-60'
                    : 'border-border hover:border-primary/50 hover:bg-primary/5'}`}>
                  <span className={`w-7 h-7 rounded-full grid place-items-center text-[13px] font-semibold shrink-0 ${state === 'right' ? 'bg-success text-primary-foreground' : state === 'wrong' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
                    {state === 'right' ? <CheckCircle2 className="w-4 h-4" /> : state === 'wrong' ? <XCircle className="w-4 h-4" /> : String.fromCharCode(65 + k)}
                  </span>
                  <span className="[&_p]:my-0"><MathMarkdown>{o}</MathMarkdown></span>
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl bg-muted/50 border border-border p-4">
              <p className={`text-[13px] font-semibold mb-1 ${picked === answerIdx ? 'text-success' : 'text-[var(--ps-tile-ink)]'}`}>{picked === answerIdx ? 'Correct!' : 'Not quite'}</p>
              <div className="text-[14px] text-foreground leading-relaxed [&_p]:my-1"><MathMarkdown>{q.explanation}</MathMarkdown></div>
              <button onClick={next} className="mt-3 h-10 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-1.5">
                {i + 1 >= questions.length ? 'See score' : 'Next'} <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
      <FlowNav onBack={previous} onNext={next} backDisabled={i === 0} nextDisabled={picked === null} nextLabel={i + 1 >= questions.length ? flowCopy.seeScore : flowCopy.next} />
    </div>
  );
}

export function TrueFalseView({ items, onComplete }: { items: TrueFalseItem[]; onComplete: (score: number) => void }) {
  const { i18n } = useTranslation();
  const packed = useMemo(() => trueFalsePayload(items), [items]);
  const translation = useContentTranslation(
    'study-truefalse',
    { items: packed, trueLabel: 'True', falseLabel: 'False' },
    i18n.language,
    i18n.language !== 'en' && items.length > 0,
  );
  const display = useMemo(
    () => parseTrueFalseTranslation(translation.values.items ?? packed, items) ?? [...items],
    [items, packed, translation.values.items],
  );
  const trueLabel = translation.values.trueLabel || 'True';
  const falseLabel = translation.values.falseLabel || 'False';
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState(false);
  const it = display[i] ?? items[i];
  const source = items[i];
  const jump = useCallback((nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= items.length) return;
    setI(nextIndex);
    setPicked(null);
  }, [items.length]);
  useFlowKeys(i, items.length, jump, !finished && Boolean(it && source));
  if (!it || !source) {
    return <p className="text-sm text-muted-foreground text-center">No statements yet.</p>;
  }
  if (finished) {
    return (
      <div className="text-center py-8">
        <p className="font-heading text-2xl text-foreground">{right} / {items.length} correct</p>
        <button onClick={() => { setI(0); setPicked(null); setRight(0); setFinished(false); }} className="mt-5 h-10 px-4 rounded-full border border-border text-sm font-semibold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" /> Retry</button>
      </div>
    );
  }
  const choose = (v: boolean) => { if (picked !== null || !source) return; setPicked(v); if (v === source.answer) setRight(r => r + 1); };
  const next = () => {
    if (picked === null) return;
    if (i + 1 >= items.length) {
      setFinished(true);
      onComplete(Math.round((right / items.length) * 100));
    } else { setI(i + 1); setPicked(null); }
  };
  const previous = () => {
    if (i === 0) return;
    setI(i - 1);
    setPicked(null);
  };
  return (
    <div className="max-w-xl mx-auto text-center" dir={translation.dir} data-flow-capture="quiz" data-quiz-flow="1">
      <ContentLanguageBar status={translation.status} showOriginal={translation.showOriginal} notice={translation.notice} onToggle={translation.toggle} />
      <FlowTrail
        steps={items.map((_, step) => ({ id: String(step), label: String(step + 1) }))}
        currentId={String(i)}
        allowAhead
        onSelect={(id) => jump(Number(id))}
        label={flowCopy.question}
      />
      <p className="text-[12px] text-muted-foreground mb-4 tabular-nums">{i + 1} / {items.length}</p>
      <motion.div key={i} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
        className="rounded-3xl border border-border bg-card shadow-[var(--shadow-card)] p-8 min-h-[160px] grid place-items-center text-[18px] font-medium text-foreground [&_p]:my-0">
        <MathMarkdown>{it.statement}</MathMarkdown>
      </motion.div>
      <div className="flex flex-col sm:flex-row justify-center gap-3 mt-5">
        {([true, false] as const).map(v => (
          <button key={String(v)} type="button" onClick={() => choose(v)} disabled={picked !== null} aria-pressed={picked === v}
            className={`h-12 w-full sm:w-36 rounded-2xl border text-[15px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              picked === null ? 'border-border hover:border-primary/50 hover:bg-primary/5'
              : v === source.answer ? 'border-success/40 bg-success/15 text-success'
              : picked === v ? 'border-[var(--ps-cyan-border)] bg-[var(--ps-tile-wash)] text-[var(--ps-tile-ink)]' : 'border-border opacity-50'}`}>
            {v ? trueLabel : falseLabel}
          </button>
        ))}
      </div>
      {picked !== null && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 text-start rounded-2xl bg-muted/50 border border-border p-4">
          <div className="text-[14px] leading-relaxed [&_p]:my-1"><MathMarkdown>{it.explanation}</MathMarkdown></div>
          <button onClick={next}
            className="mt-3 h-10 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-1.5">
            {i + 1 >= items.length ? 'See score' : 'Next'} <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      )}
      <FlowNav onBack={previous} onNext={next} backDisabled={i === 0} nextDisabled={picked === null} nextLabel={i + 1 >= items.length ? flowCopy.seeScore : flowCopy.next} />
    </div>
  );
}
