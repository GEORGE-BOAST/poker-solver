import { expect, test } from 'vitest'
import { byClass } from './poker'
import { asTreeNode, classAt, comboOf, lineOf, owed, type PreflopNode, type PreflopRecord } from './preflop'

test('hands follow the solver\'s numbering', () => {
  expect(classAt(0)).toBe('22')
  expect(classAt(1)).toBe('32o')
  expect(classAt(13)).toBe('32s')
  expect(classAt(168)).toBe('AA')
  expect(classAt(12 * 13 + 11)).toBe('AKs')
  expect(classAt(11 * 13 + 12)).toBe('AKo')
  expect(new Set(Array.from({ length: 169 }, (_, i) => classAt(i))).size).toBe(169)
})

test('a hand\'s two cards match its class', () => {
  expect(comboOf('AKs')).toBe('AsKs')
  expect(comboOf('AKo')).toBe('AsKh')
  expect(comboOf('77')).toBe('7s7h')
})

const flat = (x: number) => Array(169).fill(x)
const open: PreflopNode = {
  path: [], actor: 'BTN', pot: 1.5, invested: [0, 0.5, 1], live: [true, true, true], prob: 1,
  actions: [
    { label: 'Fold', kind: 'fold', to: 0, freq: 0.6, after: 'action' },
    { label: 'Raise 2.5', kind: 'raise', to: 2.5, freq: 0.4, after: 'action' },
  ],
  strategy: [flat(0.25), flat(0.75)], evs: [flat(0), flat(2)], reach: flat(1),
}
const facing: PreflopNode = { ...open, path: [1], actor: 'SB', invested: [2.5, 0.5, 1] }
const rec = { positions: ['BTN', 'SB', 'BB'], nodes: [open, facing] } as unknown as PreflopRecord

test('a decision becomes one weighted entry per hand', () => {
  const cells = byClass(asTreeNode(open))
  expect(cells.size).toBe(169)
  expect(cells.get('AKs')).toMatchObject({ share: 1, strategy: [0.25, 0.75], ev: 1.5 })
})

test('the line and the amount to call are read from the tree', () => {
  expect(lineOf(rec, [1])).toEqual(['BTN raises to 2.5'])
  expect(owed(rec, facing)).toBe(2)
  expect(owed(rec, open)).toBe(1)
})
