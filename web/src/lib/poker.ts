// Pure poker helpers: no React, no fetching. Shared by every page (and later by a phone app).
import type { Grade, Hand, SolvedRecord, Step, TreeNode } from './types'

export const RANKS = 'AKQJT98765432'
export const SUIT_SYMBOL: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' }
export const STREETS = ['Flop', 'Turn', 'River']

export function cardsOf(text: string): string[] {
  const out: string[] = []
  for (let i = 0; i + 1 < text.length; i += 2) out.push(text.slice(i, i + 2))
  return out
}

/** "QdAs" -> "AQo" */
export function handClass(combo: string): string {
  let [r1, s1, r2, s2] = combo
  if (RANKS.indexOf(r1) > RANKS.indexOf(r2)) [r1, s1, r2, s2] = [r2, s2, r1, s1]
  return r1 === r2 ? r1 + r2 : r1 + r2 + (s1 === s2 ? 's' : 'o')
}

/** The hand class shown at row, column of the 13x13 grid: pairs on the diagonal, suited above. */
export function gridClass(row: number, col: number): string {
  if (row === col) return RANKS[row] + RANKS[col]
  return row < col ? RANKS[row] + RANKS[col] + 's' : RANKS[col] + RANKS[row] + 'o'
}

export function combosIn(cls: string): number {
  return cls.length === 2 ? 6 : cls[2] === 's' ? 4 : 12
}

export const isPassive = (kind: string) => kind === 'fold' || kind === 'check' || kind === 'call'

export const pathKey = (path: Step[]) => path.join('-')

export function parsePath(text: string | undefined): Step[] {
  if (!text) return []
  return text
    .split('-')
    .filter(Boolean)
    .map((p) => (/^\d+$/.test(p) ? Number(p) : p))
}

export function indexNodes(rec: SolvedRecord): Map<string, TreeNode> {
  return new Map(rec.nodes.map((n) => [pathKey(n.path), n]))
}

/** Cards stored in the record directly after this path (the next street's solved cards). */
export function cardsAfter(rec: SolvedRecord, path: Step[]): string[] {
  const out = new Set<string>()
  for (const n of rec.nodes) {
    const next = n.path[path.length]
    if (n.path.length > path.length && typeof next === 'string' && path.every((p, i) => n.path[i] === p))
      out.add(next)
  }
  return [...out]
}

export interface LineStep {
  upTo: number // path length after this step
  text: string
  card?: string
}

export function lineSteps(rec: SolvedRecord, byPath: Map<string, TreeNode>, path: Step[]): LineStep[] {
  const steps: LineStep[] = []
  path.forEach((step, i) => {
    if (typeof step === 'string') return steps.push({ upTo: i + 1, text: step, card: step })
    const node = byPath.get(pathKey(path.slice(0, i)))
    if (node) steps.push({ upTo: i + 1, text: `${rec.spot.positions[node.player]} ${node.actions[step].label}` })
  })
  return steps
}

export function lineText(rec: SolvedRecord, byPath: Map<string, TreeNode>, path: Step[]): string {
  const steps = lineSteps(rec, byPath, path)
  const street = path.filter((p) => typeof p === 'string').length
  const parts = steps.map((s) =>
    s.card ? `${STREETS[cardsBefore(path, s.upTo)].toLowerCase()} ${s.card[0]}${SUIT_SYMBOL[s.card[1]]}` : s.text,
  )
  const last = path[path.length - 1]
  const opening = path.length === 0 || typeof last === 'string'
  const text = parts.join(', then ')
  if (opening) return (text ? text + '. ' : '') + `First to act on the ${STREETS[street].toLowerCase()}`
  return text
}

const cardsBefore = (path: Step[], upTo: number) =>
  path.slice(0, upTo).filter((p) => typeof p === 'string').length

export interface ClassCell {
  cls: string
  reach: number // summed reach of this class's combos at the node
  share: number // reach / combos in the class: 1 = always here
  strategy: number[]
  ev: number
  eq: number
  hands: Hand[]
}

/** Per hand class totals at a node, weighted by how often each combo gets here. */
export function byClass(node: TreeNode): Map<string, ClassCell> {
  const out = new Map<string, ClassCell>()
  for (const h of node.hands) {
    const cls = handClass(h.combo)
    let c = out.get(cls)
    if (!c) {
      c = { cls, reach: 0, share: 0, strategy: node.actions.map(() => 0), ev: 0, eq: 0, hands: [] }
      out.set(cls, c)
    }
    c.reach += h.reach
    h.strategy.forEach((p, i) => (c.strategy[i] += p * h.reach))
    c.ev += (h.ev ?? 0) * h.reach
    c.eq += (h.eq ?? 0) * h.reach
    c.hands.push(h)
  }
  for (const c of out.values()) {
    c.strategy = c.strategy.map((p) => p / c.reach)
    c.ev /= c.reach
    c.eq /= c.reach
    c.share = Math.min(1, c.reach / combosIn(c.cls))
  }
  return out
}

export function rangeSummary(node: TreeNode) {
  let reach = 0
  let ev = 0
  let eq = 0
  const freq = node.actions.map(() => 0)
  for (const h of node.hands) {
    reach += h.reach
    ev += (h.ev ?? 0) * h.reach
    eq += (h.eq ?? 0) * h.reach
    h.strategy.forEach((p, i) => (freq[i] += p * h.reach))
  }
  return { combos: reach, ev: ev / (reach || 1), eq: eq / (reach || 1), freq: freq.map((f) => f / (reach || 1)) }
}

/** How good a choice was: by how often the solver makes it, or how little it gives up. */
export function grade(freq: number, lossPct: number): Grade {
  if (freq >= 0.3 || lossPct <= 0.5) return 'good'
  if (freq >= 0.05 || lossPct <= 1.5) return 'ok'
  return 'bad'
}

export const GRADE_TEXT: Record<Grade, string> = {
  good: 'Good',
  ok: 'Playable, but not the main line',
  bad: 'Mistake',
}

export function toCall(node: TreeNode): number {
  return Math.max(...node.put) - node.put[node.player]
}

export function stackBehind(rec: SolvedRecord, node: TreeNode): number {
  return rec.spot.effective_stack - (node.put[node.player] - rec.spot.starting_pot / 2)
}

export function pickWeighted<T>(items: T[], weight: (item: T) => number): T {
  const weights = items.map(weight)
  let r = Math.random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}

export const pct = (x: number | undefined | null, digits = 0) => (x === undefined || x === null ? '–' : (x * 100).toFixed(digits) + '%')
