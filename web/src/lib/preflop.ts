import { combosIn } from './poker'
import type { TreeNode } from './types'

export interface PreflopGame {
  id: string
  name: string
  game: string // "cash" or "tournament"
  positions: string[]
  stack: number
  icm: boolean
}

export interface PreflopAction {
  label: string
  kind: string
  to: number
  freq: number
  after: string // "action" when another decision follows; otherwise how the hand goes on
}

export interface PreflopNode {
  path: number[]
  actor: string
  pot: number
  invested: number[]
  live: boolean[]
  prob: number // how often play gets here
  actions: PreflopAction[]
  strategy: number[][] // [action][hand], hands in the solver's order
  evs: number[][]
  reach: number[]
}

export interface PreflopRecord extends PreflopGame {
  solver: { name: string; version: string; commit: string }
  solve: { iterations: number; gap_bb: number }
  nodes: PreflopNode[]
}

const LOW_FIRST = '23456789TJQKA'

/** The solver numbers the 169 hands as a 13 by 13 square, low ranks first: pairs on the diagonal, suited where the row is the higher rank. */
export function classAt(index: number): string {
  const row = Math.floor(index / 13)
  const col = index % 13
  if (row === col) return LOW_FIRST[row] + LOW_FIRST[row]
  return row > col ? `${LOW_FIRST[row]}${LOW_FIRST[col]}s` : `${LOW_FIRST[col]}${LOW_FIRST[row]}o`
}

/** Two cards that make the hand, for a grid cell or to show as dealt. */
export function comboOf(cls: string, random = false): string {
  const suits = random ? [...'shdc'].sort(() => Math.random() - 0.5) : [...'shdc']
  return cls[0] + suits[0] + cls[1] + (cls[2] === 's' ? suits[0] : suits[1])
}

/**
 * A preflop decision in the shape the range grid and the readouts take: one entry per hand,
 * weighted by its number of combos, so a square's fill is how often that hand gets here.
 */
export function asTreeNode(node: PreflopNode): TreeNode {
  const hands = node.reach.flatMap((reach, i) => {
    if (reach < 0.001) return []
    const cls = classAt(i)
    const strategy = node.actions.map((_, a) => node.strategy[a][i])
    const evs = node.actions.map((_, a) => node.evs[a][i])
    const ev = strategy.reduce((t, p, a) => t + p * evs[a], 0)
    return [{ combo: comboOf(cls), reach: reach * combosIn(cls), eq: null, ev, strategy, evs }]
  })
  return { path: node.path, player: 0, pot: node.pot, put: [0, 0], actions: node.actions.map((a) => ({ label: a.label, kind: a.kind, amount: a.to })), hands }
}

export const nodeAt = (rec: PreflopRecord, path: number[]) => rec.nodes.find((n) => n.path.join('-') === path.join('-'))

/** What the acting player must add to stay in. */
export const owed = (rec: PreflopRecord, node: PreflopNode) => Math.max(...node.invested) - node.invested[rec.positions.indexOf(node.actor)]

function said(seat: string, a: PreflopAction): string {
  if (a.kind === 'fold') return `${seat} folds`
  if (a.kind === 'call') return `${seat} calls`
  if (a.kind === 'check') return `${seat} checks`
  if (a.kind === 'jam') return `${seat} goes all-in for ${a.to}`
  return `${seat} ${a.label.split(' ')[0].toLowerCase()}s to ${a.to}`
}

/** One entry per action taken to reach a path, such as "BTN raises to 2.5". */
export function lineOf(rec: PreflopRecord, path: number[]): string[] {
  const out: string[] = []
  for (let i = 0; i < path.length; i++) {
    const node = nodeAt(rec, path.slice(0, i))
    const action = node?.actions[path[i]]
    if (!node || !action) break
    out.push(said(node.actor, action))
  }
  return out
}

/** Why nothing follows an action. */
export function endText(after: string): string {
  if (after === 'fold_win') return 'Everyone else has folded: the hand ends here.'
  if (after === 'action') return 'This line is reached too rarely to be kept.'
  return 'The betting is over: the hand goes to the flop.'
}
