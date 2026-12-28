import { pathKey } from './poker'
import type { Spot, Step, TreeNode } from './types'

/**
 * A link that opens the nearest matching spot in GTO Wizard's study view. It is an ordinary
 * link for a person to follow in their own signed-in browser; nothing is fetched from it.
 *
 * Their address format is not documented, so this is built from links people have shared:
 * every seat's preflop action in order (F fold, C call, X check, R and the amount in big
 * blinds), the board with the flop highest rank first, and the number of actions before the
 * decision shown. A bet or raise must be a size their tree holds or the link goes nowhere, so
 * a size is written only where one of those shared links confirms it. Past that point the
 * link stops at the last decision that is sure to exist.
 */

interface Game {
  gametype: string
  seats: number // seats at their table; ours start at the button, so the earlier ones fold
  depth: (stack: number) => string
  opens: Record<string, number> // open sizes seen in their links, by seat
}

const GAMES: Record<string, Game> = {
  cash: { gametype: 'Cash6m50zGeneral', seats: 6, depth: (s) => String(s), opens: { BTN: 2.5, SB: 3 } },
  // Their tournament depths end .125 (the ante). No open size is confirmed at our depths.
  tournament: { gametype: 'MTTGeneral', seats: 8, depth: (s) => `${s}.125`, opens: {} },
}

const RANKS = '23456789TJQKA'
const SUITS = 'shdc'
const cardsOf = (text: string) => text.match(/../g) ?? []
/** Their order for a flop: highest rank first, ties by suit. */
const flopOrder = (flop: string) =>
  cardsOf(flop)
    .sort((a, b) => RANKS.indexOf(b[0]) - RANKS.indexOf(a[0]) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]))
    .join('')

export interface WizardLink {
  href: string
  /** How far the link gets: this exact decision, an earlier one on the board, or preflop only. */
  reach: 'here' | 'earlier' | 'preflop'
}

/** The stack each player starts with, read from the spot's id (cash100, mtt40). */
export const startingStack = (spotId: string) => Number(/^[a-z]+(\d+)/.exec(spotId)?.[1])

export function wizardLink(spot: Spot, stack: number, flop: string, path: Step[], byPath: Map<string, TreeNode>): WizardLink | undefined {
  const game = GAMES[spot.format]
  if (!game || !spot.preflop_line?.length || !stack) return undefined

  // Preflop: "BTN Raise 2.5 38%", "SB Fold 67%", "BB 3-bet 10 12%", "BTN Call 10 51%".
  const preflop: string[] = Array(game.seats - 3).fill('F')
  let raises = 0
  let sure = true
  for (const text of spot.preflop_line) {
    const [seat, verb, amount] = text.split(' ')
    if (verb === 'Fold') preflop.push('F')
    else if (verb === 'Call') preflop.push('C')
    else {
      raises += 1
      if (raises > 1 || game.opens[seat] !== Number(amount)) {
        sure = false
        break
      }
      preflop.push(`R${amount}`)
    }
  }

  const params = new URLSearchParams({ solution_type: 'gwiz', soltab: 'strategy', gametype: game.gametype, depth: game.depth(stack) })
  if (!sure) {
    params.set('preflop_actions', preflop.join('-'))
    params.set('history_spot', String(preflop.length))
    return { href: `https://app.gtowizard.com/solutions?${params}`, reach: 'preflop' }
  }

  // After the flop only checks and cards are carried: their bet sizes are not ours.
  const streets: string[][] = [[]]
  let board = flopOrder(flop)
  let carried = 0
  for (const step of path) {
    if (typeof step === 'string') {
      board += step
      streets.push([])
    } else if (byPath.get(pathKey(path.slice(0, carried)))?.actions[step]?.kind === 'check') {
      streets[streets.length - 1].push('X')
    } else break
    carried += 1
  }
  params.set('preflop_actions', preflop.join('-'))
  params.set('board', board)
  ;['flop_actions', 'turn_actions', 'river_actions'].forEach((name, i) => {
    if (streets[i]?.length) params.set(name, streets[i].join('-'))
  })
  params.set('history_spot', String(preflop.length + streets.flat().length))
  return { href: `https://app.gtowizard.com/solutions?${params}`, reach: carried === path.length ? 'here' : 'earlier' }
}
