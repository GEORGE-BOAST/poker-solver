import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// The design rules a machine can check (docs/design.md). The rest is judged in review.
const root = fileURLToPath(new URL('.', import.meta.url))
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : []
  })
const sources = files(root).map((path) => ({ path: path.slice(root.length).split(sep).join('/'), text: readFileSync(path, 'utf8') }))
const offenders = (pattern: RegExp, skip: (path: string) => boolean = () => false) =>
  sources.filter((s) => !skip(s.path) && pattern.test(s.text)).map((s) => s.path)

test('no colour is written outside the tokens', () => {
  expect(offenders(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(/)).toEqual([])
})

test('no inline style', () => {
  expect(offenders(/\bstyle=/)).toEqual([])
})

test('no arbitrary value, important flag or theme branch in a class', () => {
  expect(offenders(/className=[^>]*?(\[[^\]]*(px|rem|%|#|var\()[^\]]*\]|dark:|!important)/s)).toEqual([])
  expect(offenders(/["'`\s](w|h|min-w|max-w|min-h|max-h|text|bg|p|m|gap|grid-cols|top|left|right|bottom|inset|outline-offset)-\[/)).toEqual([])
})

test('no uppercase labels, shadows or screen breakpoints', () => {
  expect(offenders(/\buppercase\b|\bshadow(-\w+)?\b(?!:)|["'`\s](sm|md|lg|xl|2xl):/)).toEqual([])
})

test('drawing happens only in components/charts, and icons come only from components/ui/icon', () => {
  expect(offenders(/<svg|<canvas/, (p) => p.startsWith('components/charts/'))).toEqual([])
  expect(offenders(/from 'lucide-react'/, (p) => p === 'components/ui/icon.tsx')).toEqual([])
})

test('the page width variants are written only in the shell, the layout of a page and the charts', () => {
  expect(offenders(/@(compact|roomy):/, (p) => /^(shell|features|components\/charts)\//.test(p))).toEqual([])
})
