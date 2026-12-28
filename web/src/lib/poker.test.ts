import { expect, test } from 'vitest'
import { slotsOf } from '@/components/charts/actions'
import { byClass, cardsAfter, grade, gridClass, handClass, lineText, indexNodes, parsePath, pathKey } from './poker'
import type { SolvedRecord, TreeNode } from './types'

const node = (path: TreeNode['path'], player: 0 | 1, labels: string[]): TreeNode => ({
  path,
  player,
  pot: 10,
  put: [5, 5],
  actions: labels.map((label) => ({ label, kind: label.split(' ')[0].toLowerCase(), amount: 0 })),
  hands: [
    { combo: 'AsAh', reach: 1, eq: 0.8, ev: 6, strategy: [0.25, 0.75], evs: [5, 6] },
    { combo: 'AsAd', reach: 0.5, eq: 0.8, ev: 6, strategy: [1, 0], evs: [6, 5] },
  ],
})
const rec = {
  spot: { positions: ['BB', 'BTN'] },
  nodes: [node([], 0, ['Check', 'Bet 3']), node([0], 1, ['Check', 'Bet 3']), node([0, 0, '7h'], 0, ['Check', 'Bet 6'])],
} as unknown as SolvedRecord

test('hand classes and grid', () => {
  expect(handClass('QdAs')).toBe('AQo')
  expect(handClass('7s8s')).toBe('87s')
  expect(gridClass(0, 0)).toBe('AA')
  expect(gridClass(0, 1)).toBe('AKs')
  expect(gridClass(1, 0)).toBe('AKo')
})

test('paths round-trip and cards are found', () => {
  expect(parsePath(pathKey([0, 0, '7h', 1]))).toEqual([0, 0, '7h', 1])
  expect(cardsAfter(rec, [0, 0])).toEqual(['7h'])
  expect(cardsAfter(rec, [0])).toEqual([])
})

test('line text names streets', () => {
  const by = indexNodes(rec)
  expect(lineText(rec, by, [])).toBe('First to act on the flop')
  expect(lineText(rec, by, [0])).toBe('BB Check')
  expect(lineText(rec, by, [0, 0, '7h'])).toBe('BB Check, then BTN Check, then turn 7♥. First to act on the turn')
})

test('class totals are weighted by reach', () => {
  const aa = byClass(rec.nodes[0]).get('AA')!
  expect(aa.reach).toBe(1.5)
  expect(aa.strategy[0]).toBeCloseTo(0.5)
  expect(aa.share).toBeCloseTo(0.25)
})

test('grades and colours', () => {
  expect(grade(0.4, 5)).toBe('good')
  expect(grade(0.1, 5)).toBe('ok')
  expect(grade(0, 5)).toBe('bad')
  expect(slotsOf(rec.nodes[0].actions)).toEqual(['passive', 'bet-2'])
})

test('missed hands come back, then drop out after three good answers', async () => {
  const { reviewAfter, FIRST_GAP } = await import('./progress')
  const item = { spotId: 's', board: 'Kc8c3d', path: '0', hand: 'AsKh' }
  expect(reviewAfter([], item, 'good', 1)).toEqual([])
  let list = reviewAfter([], item, 'bad', 10)
  expect(list).toEqual([{ ...item, gap: FIRST_GAP, due: 10 + FIRST_GAP }])
  list = reviewAfter(list, item, 'good', 14)
  expect(list[0]).toMatchObject({ gap: 12, due: 26 })
  list = reviewAfter(list, item, 'ok', 26)
  expect(list[0]).toMatchObject({ gap: 12, due: 38 })
  list = reviewAfter(list, item, 'good', 38)
  expect(list[0]).toMatchObject({ gap: 36, due: 74 })
  expect(reviewAfter(list, item, 'good', 74)).toEqual([])
  expect(reviewAfter(list, item, 'bad', 74)[0]).toMatchObject({ gap: FIRST_GAP, due: 78 })
})
