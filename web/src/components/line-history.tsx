import { STREETS, pathKey } from '@/lib/poker'
import type { SolvedRecord, Step, TreeNode } from '@/lib/types'

/** "Bet 1.82 (33%)" as a verb: "bets 1.82 (33%)", or "bet 1.82 (33%)" after "you". */
function said(label: string, you: boolean): string {
  const [word, ...rest] = label.split(' ')
  const tail = rest.length ? ' ' + rest.join(' ') : ''
  const verb = word.toLowerCase()
  if (verb === 'all-in') return (you ? 'go all-in' : 'goes all-in') + (tail ? ` for${tail}` : '')
  return (you ? verb : verb + 's') + tail
}

/** The hand so far, one row per street, ending on whose move it is. `hero` is the seat shown as "you". */
export function LineHistory({ rec, byPath, path, hero }: { rec: SolvedRecord; byPath: Map<string, TreeNode>; path: Step[]; hero: number }) {
  const rows: string[][] = [[]]
  path.forEach((step, i) => {
    if (typeof step === 'string') return rows.push([])
    const node = byPath.get(pathKey(path.slice(0, i)))
    if (!node) return
    const you = node.player === hero
    rows[rows.length - 1].push(`${you ? 'you' : rec.spot.positions[node.player]} ${said(node.actions[step].label, you)}`)
  })
  return (
    <ol className="space-y-1">
      {rows.map((acts, street) => {
        const last = street === rows.length - 1
        const text = acts.join(', ')
        return (
          <li key={street} className="flex gap-3">
            <span className="w-10 shrink-0 text-muted-foreground">{STREETS[street]}</span>
            <span>
              {text && text[0].toUpperCase() + text.slice(1)}
              {last && <span className="font-semibold">{text ? '. Your move.' : 'You are first to act.'}</span>}
              {!last && '.'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
