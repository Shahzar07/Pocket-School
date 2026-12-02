'use client';

import Link from 'next/link';
import { flowCopy } from '@/lib/flow/copy';
import { flowIndex, flowStepOpen, type FlowStep } from '@/lib/flow/steps';

const future = 'text-sm font-semibold text-foreground/45 dark:text-foreground/45';
const done = 'text-sm font-semibold text-primary underline-offset-4 hover:underline dark:text-foreground';
const current = 'rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-foreground';

export function FlowTrail({
  steps,
  currentId,
  hrefFor,
  onSelect,
  allowAhead = false,
  label = flowCopy.trail,
  dataAttr,
}: {
  steps: readonly FlowStep[];
  currentId: string;
  hrefFor?: (id: string) => string | null;
  onSelect?: (id: string) => void;
  allowAhead?: boolean;
  label?: string;
  /** Extra data attribute, such as data-tab, set to the step id. */
  dataAttr?: string;
}) {
  const index = flowIndex(steps, currentId);
  return (
    <nav aria-label={label} data-flow-trail className="overflow-x-auto">
      <ol className="flex min-w-max items-center gap-1 py-1">
        {steps.map((step, stepIndex) => {
          const active = stepIndex === index;
          const complete = stepIndex < index;
          const open = flowStepOpen(stepIndex, index, allowAhead);
          const href = open && hrefFor ? hrefFor(step.id) : null;
          const mark = dataAttr ? { [dataAttr]: step.id } : {};
          return (
            <li key={step.id} className="flex items-center gap-1">
              {stepIndex > 0 ? <span aria-hidden className="px-0.5 text-primary dark:text-foreground">→</span> : null}
              {active ? (
                <span data-flow-step={step.id} aria-current="step" className={current} {...mark}>{step.label}</span>
              ) : href ? (
                <Link data-flow-step={step.id} href={href} className={done} {...mark}>{step.label}</Link>
              ) : onSelect && (complete || allowAhead) ? (
                <button
                  type="button"
                  data-flow-step={step.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onSelect(step.id)}
                  className={complete ? done : future}
                  {...mark}
                >
                  {step.label}
                </button>
              ) : (
                <span data-flow-step={step.id} className={complete ? done : future} {...mark}>{step.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
