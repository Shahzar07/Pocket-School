'use client';

import { motion, useReducedMotion } from 'motion/react';
import { motionTokens } from './tokens';

// beUI's sliding tab indicator, scoped per control. Existing links and tab
// primitives retain ownership of focus, keyboard behavior and selection.
export function Selection({ id, line = false }: { id: string; line?: boolean }) {
  const still = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      data-selection={line ? 'line' : 'fill'}
      layoutId={still ? undefined : id}
      initial={false}
      transition={line ? { type: 'spring', stiffness: 245, damping: 36, mass: 1.2 } : motionTokens.spring.responsive}
    />
  );
}
