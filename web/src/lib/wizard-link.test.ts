import { expect, test } from 'vitest'
import { indexNodes } from './poker'
import type { SolvedRecord, Spot, TreeNode } from './types'
import { wizardLink } from './wizard-link'

const node = (path: TreeNode['path']): TreeNode => ({
  path,
  player: 0,
  pot: 5.5,
  put: [0, 0],
  actions: [
    { label: 'Check', kind: 'check', amount: 0 },
    { label: 'Bet 1.82 (33%)', kind: 'bet', amount: 1.82 },
  ],
  hands: [],
})
const byPath = indexNodes({ nodes: [node([]), node([0]), node([0, 0, '3c']), node([0, 0, '3c', 0]), node([1])] } as unknown as SolvedRecord)
const spot = (format: string, preflop_line: string[]) => ({ format, preflop_line }) as unknown as Spot
const query = (href: string) => Object.fromEntries(new URL(href).searchParams)

const srp = spot('cash', ['BTN Raise 2.5 38%', 'SB Fold 67%', 'BB Call 2.5 38%'])

test('a single-raised cash pot opens on the flop, with the flop highest rank first', () => {
  const link = wizardLink(srp, 100, '2d7hKs', [], byPath)!
  expect(link.reach).toBe('here')
  expect(query(link.href)).toMatchObject({ gametype: 'Cash6m50zGeneral', depth: '100', preflop_actions: 'F-F-F-R2.5-F-C', board: 'Ks7h2d', history_spot: '6' })
  expect(new URL(link.href).searchParams.has('flop_actions')).toBe(false)
})

test('checks and cards are carried down the streets', () => {
  const link = wizardLink(srp, 100, 'Ks7h2d', [0, 0, '3c', 0], byPath)!
  expect(link.reach).toBe('here')
  expect(query(link.href)).toMatchObject({ board: 'Ks7h2d3c', flop_actions: 'X-X', turn_actions: 'X', history_spot: '9' })
})

test('a bet is not carried: the link stops at the decision before it', () => {
  const link = wizardLink(srp, 100, 'Ks7h2d', [0, 1], byPath)!
  expect(link.reach).toBe('earlier')
  expect(query(link.href)).toMatchObject({ flop_actions: 'X', history_spot: '7' })
})

test('the small blind opens to 3 in their tree', () => {
  const link = wizardLink(spot('cash', ['BTN Fold 62%', 'SB Raise 3 47%', 'BB Call 3 46%']), 100, 'Ks7h2d', [], byPath)!
  expect(query(link.href).preflop_actions).toBe('F-F-F-F-R3-C')
})

test('a 3-bet pot stops at the 3-bet decision, before a size that may not exist', () => {
  const link = wizardLink(spot('cash', ['BTN Raise 2.5 38%', 'SB Fold 67%', 'BB 3-bet 10 12%', 'BTN Call 10 51%']), 100, 'Ks7h2d', [], byPath)!
  expect(link.reach).toBe('preflop')
  expect(query(link.href)).toMatchObject({ preflop_actions: 'F-F-F-R2.5-F', history_spot: '5' })
  expect(new URL(link.href).searchParams.has('board')).toBe(false)
})

test('a tournament spot opens at the first raise decision, eight-handed', () => {
  const link = wizardLink(spot('tournament', ['BTN Raise 2.2 44%', 'SB Fold 45%', 'BB Call 2.2 69%']), 40, 'Ks7h2d', [], byPath)!
  expect(link.reach).toBe('preflop')
  expect(query(link.href)).toMatchObject({ gametype: 'MTTGeneral', depth: '40.125', preflop_actions: 'F-F-F-F-F', history_spot: '5' })
})

test('no link for a format it does not know', () => {
  expect(wizardLink(spot('spins', ['BTN Raise 2 40%']), 25, 'Ks7h2d', [], byPath)).toBeUndefined()
})
