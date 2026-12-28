import { expect, test } from 'vitest'
import { handType, typeBreakdown } from './handtype'
import type { TreeNode } from './types'

const made = (combo: string, board: string) => handType(combo, board).made
const draws = (combo: string, board: string) => handType(combo, board).draws

test('pairs are named by what the hole cards add', () => {
  expect(made('AsKh', 'Kc8c3d')).toBe('Top pair')
  expect(made('8s7s', 'Kc8c3d')).toBe('Second pair')
  expect(made('3s4s', 'Kc8c3d')).toBe('Low pair')
  expect(made('AsAh', 'Kc8c3d')).toBe('Overpair')
  expect(made('QsQh', 'Kc8c3d')).toBe('Underpair')
  expect(made('AsQh', 'Kc8c3d')).toBe('Ace high')
  expect(made('QsJh', 'Kc8c3d')).toBe('Nothing')
  expect(made('AsQh', 'KcKd3d')).toBe('Ace high') // the pair is on the board
  expect(made('AsKh', 'KcQdQs')).toBe('Top pair') // board pair does not make it two pair
})

test('stronger hands', () => {
  expect(made('8s8h', 'Kc8c3d')).toBe('Set')
  expect(made('Ks9h', 'KcKd3d')).toBe('Trips')
  expect(made('Ks8h', 'Kc8c3d')).toBe('Two pair')
  expect(made('5s4h', 'Ac2d3d')).toBe('Straight')
  expect(made('AcTc', 'Kc8c3c')).toBe('Flush')
  expect(made('KsKh', 'Kc8c8d')).toBe('Full house or better')
  expect(made('QcJc', 'KcTc9c')).toBe('Full house or better') // straight flush
})

test('draws', () => {
  expect(draws('AcTc', 'Kc8c3d')).toEqual(['Flush draw'])
  expect(draws('JsTs', 'Qc9c3d')).toEqual(['Open-ended straight draw'])
  expect(draws('JsTs', 'Kc9c3d')).toEqual(['Gutshot'])
  expect(draws('AsKh', 'QcJcTc8c')).toEqual([]) // made straight; the flush draw is the board's
  expect(draws('2s2h', '6c7c8d9d')).toEqual([]) // the board's draw, not the hand's
  expect(draws('AcTc', 'Kc8c3d2s7h')).toEqual([]) // nothing to draw to on the river
})

test('breakdown shares add up over made hands', () => {
  const node = {
    path: [], player: 0, pot: 10, put: [5, 5],
    actions: [{ label: 'Check', kind: 'check', amount: 0 }, { label: 'Bet 3', kind: 'bet', amount: 3 }],
    hands: [
      { combo: 'AsKh', reach: 1, eq: 0.7, ev: 6, strategy: [0, 1], evs: [5, 6] },
      { combo: 'AcTc', reach: 1, eq: 0.5, ev: 4, strategy: [1, 0], evs: [4, 3] },
    ],
  } as TreeNode
  const rows = typeBreakdown(node, 'Kc8c3d')
  expect(rows.map((r) => r.type)).toEqual(['Top pair', 'Ace high', 'Flush draw'])
  expect(rows.filter((r) => !r.draw).reduce((t, r) => t + r.share, 0)).toBeCloseTo(1)
  expect(rows[0].strategy).toEqual([0, 1])
})
