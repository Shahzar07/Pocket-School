'use client'
// Adapted from Kobra's free morphing-icons registry. Only the menu glyph is needed.
import { useEffect, type ComponentProps, type ReactNode } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type Transition } from 'motion/react'
import { cn } from '@/lib/utils'
const MORPH: Transition = { type: 'spring', duration: 0.5, bounce: 0 }
function useMorph(target: number, transition: Transition = MORPH, delay = 0) {
  const value = useMotionValue(target)
  const still = useReducedMotion()
  useEffect(() => {
    if (value.get() === target && !value.isAnimating()) return
    const controls = animate(value, target, still ? { duration: 0 } : { ...transition, delay })
    return () => controls.stop()
  }, [value, target, still, transition, delay])
  return value
}

type Pt = readonly [number, number]

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (x: number) => x * x * (3 - 2 * x)
const stage = (t: number, from: number, to: number) => smooth(clamp01((t - from) / (to - from)))

const n = (v: number) => Math.round(v * 1000) / 1000
const pt = (p: Pt) => `${n(p[0])} ${n(p[1])}`
const line = (a: Pt, b: Pt) => `M${pt(a)}L${pt(b)}`

type MorphingIconProps = Omit<ComponentProps<'svg'>, 'children'> & {
  size?: number
  strokeWidth?: number
}

function Glyph({
  size = 24,
  strokeWidth = 1.5,
  className,
  children,
  ...props
}: MorphingIconProps & { children: ReactNode }) {
  return (
    <svg
      data-slot="morphing-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn('shrink-0', className)}
      {...props}
    >
      {children}
    </svg>
  )
}
function bar(v: number, from: number, turn: 1 | -1) {
  const travel = stage(v, 0, 0.6)
  const rotate = stage(v, 0.3, 1)
  const cy = lerp(from, 12, travel)
  const angle = (turn * Math.PI * rotate) / 4
  const half = lerp(8, 8.485, rotate)
  const dx = half * Math.cos(angle)
  const dy = half * Math.sin(angle)
  return line([12 - dx, cy - dy], [12 + dx, cy + dy])
}

export function MenuIcon({ open = false, ...props }: MorphingIconProps & { open?: boolean }) {
  const t = useMorph(open ? 1 : 0)
  const top = useTransform(t, (v) => bar(v, 5, 1))
  const bottom = useTransform(t, (v) => bar(v, 19, -1))
  const middle = useTransform(t, (v) => {
    const half = lerp(8, 0, stage(v, 0, 0.4))
    return line([12 - half, 12], [12 + half, 12])
  })
  const middleOpacity = useTransform(t, (v) => 1 - stage(v, 0.05, 0.3))
  return (
    <Glyph {...props}>
      <motion.path d={top} />
      <motion.path d={middle} opacity={middleOpacity} />
      <motion.path d={bottom} />
    </Glyph>
  )
}
