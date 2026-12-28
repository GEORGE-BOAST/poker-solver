import { useMemo, useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { byClass, gridClass, pct } from '@/lib/poker'
import type { ClassCell } from '@/lib/poker'
import type { TreeNode } from '@/lib/types'
import { FILL, RAMP, RAMP_SWATCH, slotsOf } from './actions'

export type GridView = 'strategy' | 'ev' | 'equity'

interface Props {
  node: TreeNode
  view?: GridView
  selected?: string
  onSelect?: (cls: string) => void
  /** The hand under the pointer or the keyboard, for a readout drawn by the caller. */
  onHover?: (cls: string | undefined) => void
}

const STEPS = RAMP.length

/**
 * The 13 by 13 grid of hands. In the strategy view each square is split by action, and the
 * fill's height is how often the hand gets here. In the EV and equity views a square takes one
 * of five steps of a single-hue ramp. The grid is one Tab stop; the arrow keys move inside it.
 */
export function RangeGrid({ node, view = 'strategy', selected, onSelect, onHover }: Props) {
  const cells = useMemo(() => byClass(node), [node])
  const slots = useMemo(() => slotsOf(node.actions), [node])
  const root = useRef<HTMLDivElement>(null)

  const value = (c: ClassCell) => (view === 'equity' ? c.eq : c.ev)
  // The edges between the five steps. Equity is cut evenly; EV is cut so each step holds a
  // fifth of the hands, because a few very strong hands would otherwise flatten the rest.
  const edges = useMemo(() => {
    if (view === 'equity') return [0, 0.2, 0.4, 0.6, 0.8, 1]
    const evs = [...cells.values()].map((c) => c.ev).sort((x, y) => x - y)
    if (!evs.length) return [0, 0, 0, 0, 0, 0]
    return Array.from({ length: STEPS + 1 }, (_, i) => evs[Math.min(evs.length - 1, Math.floor((i / STEPS) * evs.length))])
  }, [cells, view])
  const stepOf = (x: number) => {
    let step = 0
    while (step < STEPS - 1 && x >= edges[step + 1]) step++
    return step
  }
  const show = (x: number) => (view === 'equity' ? pct(x) : num(x, 1))

  const start = selected && cells.has(selected) ? selected : ([...cells.keys()][0] ?? gridClass(0, 0))

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -13, ArrowDown: 13 }[e.key]
    if (!move) return
    const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = buttons[at + move]
    // Left and right stay on their row.
    if (!next || (Math.abs(move) === 1 && Math.floor((at + move) / 13) !== Math.floor(at / 13))) return
    e.preventDefault()
    next.focus()
  }

  return (
    <div>
      <div
        ref={root}
        role="grid"
        aria-label="Range by hand"
        onKeyDown={onKeyDown}
        onPointerLeave={() => onHover?.(undefined)}
        className="grid grid-cols-13 gap-px overflow-hidden rounded-panel border border-border bg-border select-none"
      >
        {Array.from({ length: 13 }, (_, row) => (
          <div key={row} role="row" className="contents">
            {Array.from({ length: 13 }, (_, col) => {
              const cls = gridClass(row, col)
              const c = cells.get(cls)
              const tall = c ? Math.max(8, c.share * 100) : 0
              let at = 0
              return (
                <button
                  key={cls}
                  type="button"
                  role="gridcell"
                  tabIndex={cls === start ? 0 : -1}
                  aria-selected={selected === cls}
                  aria-label={
                    c
                      ? `${cls}: ` + node.actions.map((a, i) => `${a.label} ${pct(c.strategy[i])}`).join(', ') + `. EV ${num(c.ev)} bb, equity ${pct(c.eq)}`
                      : `${cls}: not in the range here`
                  }
                  aria-disabled={!c}
                  onClick={() => c && onSelect?.(cls)}
                  onPointerEnter={() => onHover?.(c ? cls : undefined)}
                  onFocus={() => onHover?.(c ? cls : undefined)}
                  className="group relative aspect-square min-w-0 bg-grid-empty text-left focus-visible:outline-none"
                >
                  {c && (
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
                      {view === 'strategy' ? (
                        c.strategy.map((p, i) => {
                          const x = at
                          at += p * 100
                          return p > 0 ? <rect key={i} x={x} y={100 - tall} width={p * 100 + 0.5} height={tall} className={FILL[slots[i]]} /> : null
                        })
                      ) : (
                        <rect x={0} y={0} width={100} height={100} className={RAMP[stepOf(value(c))]} />
                      )}
                    </svg>
                  )}
                  <span className={cn('absolute top-0.5 left-0.5 font-mono text-label leading-none font-semibold', !c ? 'text-muted-foreground' : view === 'strategy' ? 'cell-label' : stepOf(value(c)) >= 3 ? 'text-ramp-ink-high' : 'text-ramp-ink-low')}>
                    {cls}
                  </span>
                  {c && view !== 'strategy' && (
                    <span className={cn('tabular absolute right-0.5 bottom-0.5 hidden font-mono text-label leading-none @compact:block', stepOf(value(c)) >= 3 ? 'text-ramp-ink-high' : 'text-ramp-ink-low')}>
                      {show(value(c))}
                    </span>
                  )}
                  {/* Drawn over the fill, which would cover an outline on the button itself. */}
                  <span aria-hidden className={cn('absolute inset-0 border-2', 'outline-1 -outline-offset-3 outline-panel', selected === cls ? 'border-foreground group-focus-visible:border-accent' : 'hidden border-accent group-focus-visible:block')} />
                </button>
              )
            })}
          </div>
        ))}
      </div>
      {view !== 'strategy' && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1" aria-label={view === 'equity' ? 'Equity' : 'EV in big blinds'}>
          {RAMP_SWATCH.map((swatch, i) => {
            const from = edges[i]
            const to = edges[i + 1]
            return (
              <li key={swatch} className="flex items-center gap-2">
                <span aria-hidden className={cn('inline-block size-dot rounded-panel', swatch)} />
                <span className="tabular font-mono text-muted-foreground">
                  {show(from)} to {show(to)}
                  {view === 'ev' && i === STEPS - 1 ? ' bb' : ''}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
