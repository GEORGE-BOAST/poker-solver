import { isPassive } from '@/lib/poker'
import type { Action } from '@/lib/types'

/** An action's place in the fixed colour order: fold, check or call, then bets by size. */
export type Slot = 'fold' | 'passive' | 'bet-1' | 'bet-2' | 'bet-3' | 'bet-4'

/** The slot follows the action, not its position: a lone bet is always the second bet colour. */
export function slotsOf(actions: Action[]): Slot[] {
  const bets = actions.map((a, i) => (isPassive(a.kind) ? -1 : i)).filter((i) => i >= 0)
  return actions.map((a, i) => {
    if (a.kind === 'fold') return 'fold'
    if (isPassive(a.kind)) return 'passive'
    const level = bets.length === 1 ? 2 : 1 + Math.round((bets.indexOf(i) / (bets.length - 1)) * 3)
    return `bet-${level}` as Slot
  })
}

export const FILL: Record<Slot, string> = {
  fold: 'fill-act-fold',
  passive: 'fill-act-passive',
  'bet-1': 'fill-act-bet-1',
  'bet-2': 'fill-act-bet-2',
  'bet-3': 'fill-act-bet-3',
  'bet-4': 'fill-act-bet-4',
}

export const SWATCH: Record<Slot, string> = {
  fold: 'bg-act-fold',
  passive: 'bg-act-passive',
  'bet-1': 'bg-act-bet-1',
  'bet-2': 'bg-act-bet-2',
  'bet-3': 'bg-act-bet-3',
  'bet-4': 'bg-act-bet-4',
}

export const RAMP = ['fill-ramp-1', 'fill-ramp-2', 'fill-ramp-3', 'fill-ramp-4', 'fill-ramp-5']
export const RAMP_SWATCH = ['bg-ramp-1', 'bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5']
