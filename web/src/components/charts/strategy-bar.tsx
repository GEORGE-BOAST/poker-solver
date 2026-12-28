import { cn } from '@/lib/cn'
import { pct } from '@/lib/poker'
import type { Action } from '@/lib/types'
import { FILL, SWATCH, slotsOf } from './actions'

const GAP = 0.6 // of 100: the sliver of surface between two segments

/** How often each action is taken, as one bar split in the fixed action order. */
export function StrategyBar({ actions, freq, className }: { actions: Action[]; freq: number[]; className?: string }) {
  const slots = slotsOf(actions)
  const shown = freq.map((f, i) => ({ f, i })).filter((s) => s.f >= 0.005)
  let at = 0
  return (
    <svg
      viewBox="0 0 100 10"
      preserveAspectRatio="none"
      role="img"
      aria-label={shown.map(({ f, i }) => `${actions[i].label} ${pct(f)}`).join(', ') || 'Never'}
      className={cn('block h-bar w-full rounded-panel bg-grid-empty', className)}
    >
      {shown.map(({ f, i }, k) => {
        const x = at
        at += f * 100
        const last = k === shown.length - 1
        return <rect key={i} x={x} y={0} width={Math.max(0, f * 100 - (last ? 0 : GAP))} height={10} className={FILL[slots[i]]} />
      })}
    </svg>
  )
}

/** A square of an action's colour, beside its name. */
export function ActionSwatch({ actions, index }: { actions: Action[]; index: number }) {
  return <span aria-hidden className={cn('inline-block size-dot shrink-0 rounded-panel', SWATCH[slotsOf(actions)[index]])} />
}

/** The actions with their colours and a figure each: a chart's legend, and its readout. */
export function ActionLegend({ actions, freq }: { actions: Action[]; freq?: number[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {actions.map((a, i) => (
        <li key={i} className="flex items-center gap-2">
          <ActionSwatch actions={actions} index={i} />
          <span>{a.label}</span>
          {freq && <span className="tabular font-mono text-muted-foreground">{pct(freq[i] ?? 0)}</span>}
        </li>
      ))}
    </ul>
  )
}
