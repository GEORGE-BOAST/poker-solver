export type Step = number | string // action index, or a card such as "7h"

export interface Action {
  label: string
  kind: string
  amount: number
}

export interface Hand {
  combo: string
  reach: number
  eq: number | null
  ev: number | null
  strategy: number[]
  evs: number[]
}

export interface TreeNode {
  path: Step[]
  street?: number
  board?: string
  player: 0 | 1
  pot: number
  put: [number, number]
  actions: Action[]
  hands: Hand[]
}

export interface Spot {
  id: string
  name: string
  format: string
  positions: [string, string]
  starting_pot: number
  effective_stack: number
  preflop_line?: string[]
  tree_note?: string
  icm?: unknown
}

export interface SolvedRecord {
  format: number
  spot: Spot
  board: string
  solver: { name: string; version: string; commit: string }
  solve: { iterations: number; exploit_pct: number; seconds: number }
  root: { combos: number; eq: number; ev: number }[]
  nodes: TreeNode[]
  runouts?: { cards: string[]; all_lines: boolean }[]
}

export interface LibrarySpot {
  id: string
  name: string
  format: string
  positions: [string, string]
  icm: boolean
  boards: string[]
}

export interface Decision {
  street?: string
  line: string
  chose: string
  out_of_range?: boolean
  freq?: number
  best?: string
  loss_bb?: number
  loss_pct?: number
  grade?: Grade
}

export interface ReviewedHand {
  id: string
  date: string
  spot_id: string
  spot: string
  pos: string
  cards: string
  board: string
  turn?: string
  river?: string
  effective_bb: number
  preflop_weight: number
  status: 'queued' | 'reviewed'
  later_queued?: boolean
  decisions: Decision[]
}

export interface HandsReport {
  files: number
  total: number
  matched: number
  reviewed: number
  queued: number
  reasons: [string, number][]
  leaks: { spot: string; n: number; bad: number; loss_pct: number }[]
  hands: ReviewedHand[]
}

export type Grade = 'good' | 'ok' | 'bad'
