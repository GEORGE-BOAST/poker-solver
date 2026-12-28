import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RangeGrid } from '@/components/charts/range-grid'
import { Readout } from '@/components/charts/readout'
import { ActionSwatch, StrategyBar } from '@/components/charts/strategy-bar'
import { LineHistory } from '@/components/line-history'
import { Badge } from '@/components/ui/badge'
import { Button, ChoiceButton } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { KpiRow } from '@/components/ui/kpi'
import { Num } from '@/components/ui/num'
import { Panel } from '@/components/ui/panel'
import { Cards } from '@/components/ui/playing-card'
import { Segmented } from '@/components/ui/segmented'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states'
import { Table, Td, Th } from '@/components/ui/table'
import { libraryQuery, recordQuery } from '@/lib/api'
import { num } from '@/lib/format'
import { handType } from '@/lib/handtype'
import {
  GRADE_TEXT, STREETS, grade, handClass, indexNodes, lineText, pathKey, pct, pickWeighted, stackBehind, toCall,
} from '@/lib/poker'
import { addTo, dueReviews, getProgress, reviewAfter, updateProgress, useProgress } from '@/lib/progress'
import type { Hand, LibrarySpot, SolvedRecord, TreeNode } from '@/lib/types'

interface Question {
  spot: LibrarySpot
  rec: SolvedRecord
  node: TreeNode
  hand: Hand
  repeat?: boolean // a hand answered badly before, brought back
}
type StreetFilter = 'all' | '0' | '1' | '2'

/** Unseen spots come up more; after that, spots where more EV is being lost. */
function spotWeight(id: string, weak: boolean) {
  if (!weak) return 1
  const s = getProgress().stats[id]
  if (!s || s.n < 5) return 2
  return 1 + Math.min(5, (s.lossPct / s.n) * 2)
}

export function TrainerPage() {
  const { data: library } = useSuspenseQuery(libraryQuery)
  const client = useQueryClient()
  const progress = useProgress()
  const [streets, setStreets] = useState<StreetFilter>('all')
  const [weak, setWeak] = useState(true)
  const [repeat, setRepeat] = useState(true)
  const [question, setQuestion] = useState<Question | null>(null)
  const [choice, setChoice] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [failed, setFailed] = useState('')
  const dealing = useRef(false) // true while the next hand is being fetched: no answer counts
  const [session, setSession] = useState({ n: 0, loss: 0 })
  const active = useMemo(() => library.filter((s) => !progress.off.includes(s.id)), [library, progress.off])
  const turn = useRef(0)

  const next = useCallback(async () => {
    const mine = ++turn.current
    dealing.current = true
    setFailed('')
    setChoice(null)
    if (!active.length) {
      setQuestion(null)
      return setNote(library.length ? 'Pick at least one spot.' : 'No solved flops yet. Run build_library.py first.')
    }
    // Hands answered badly before come back first, once enough other hands have gone by.
    for (const item of repeat ? dueReviews(getProgress()) : []) {
      const spot = active.find((s) => s.id === item.spotId)
      if (!spot) continue
      const rec = await client.fetchQuery(recordQuery(item.spotId, item.board)).catch(() => null)
      if (mine !== turn.current) return
      const node = rec?.nodes.find((n) => pathKey(n.path) === item.path)
      const hand = node?.hands.find((h) => h.combo === item.hand)
      if (!rec || !node || !hand) {
        // The flop was solved again and this line is gone.
        updateProgress((p) => ({ ...p, review: p.review.filter((r) => r !== item) }))
        continue
      }
      if (streets !== 'all' && String(node.street ?? 0) !== streets) continue
      setNote('')
      dealing.current = false
      return setQuestion({ spot, rec, node, hand, repeat: true })
    }
    for (let tries = 0; tries < 30; tries++) {
      const spot = pickWeighted(active, (s) => spotWeight(s.id, weak))
      const board = spot.boards[Math.floor(Math.random() * spot.boards.length)]
      let rec: SolvedRecord
      try {
        rec = await client.fetchQuery(recordQuery(spot.id, board))
      } catch (e) {
        setQuestion(null)
        return setFailed((e as Error).message)
      }
      if (mine !== turn.current) return
      const nodes = rec.nodes.filter(
        (n) => (streets === 'all' || String(n.street ?? 0) === streets) && n.hands.some((h) => h.reach >= 0.05),
      )
      if (!nodes.length) continue
      const node = pickWeighted(nodes, (n) => Math.sqrt(n.hands.reduce((t, h) => t + h.reach, 0)))
      // Favour hands with a real decision: one-way hands still come up, about a quarter as often.
      const hand = pickWeighted(
        node.hands.filter((h) => h.reach >= 0.05),
        (h) => h.reach * (0.3 + 1 - Math.max(...h.strategy)),
      )
      setNote('')
      dealing.current = false
      return setQuestion({ spot, rec, node, hand })
    }
    setQuestion(null)
    setNote(`No solved ${STREETS[Number(streets)]?.toLowerCase() ?? ''} decisions yet for these spots. They arrive as flops are re-solved.`)
  }, [active, client, library.length, streets, weak, repeat])

  useEffect(() => {
    void next()
  }, [next])

  const answer = useCallback(
    (i: number) => {
      if (!question || dealing.current || choice !== null || i >= question.node.actions.length) return
      const { spot, rec, node, hand } = question
      const best = Math.max(...hand.evs)
      const lossPct = ((best - hand.evs[i]) / node.pot) * 100
      const g = grade(hand.strategy[i], lossPct)
      setChoice(i)
      setSession((s) => ({ n: s.n + 1, loss: s.loss + lossPct }))
      updateProgress((p0) => {
        const bad = g === 'bad'
        const asked = p0.asked + 1
        const groups = { ...p0.groups }
        for (const k of [
          `street:${node.street ?? 0}`,
          `type:${handType(hand.combo, node.board ?? rec.board).made}`,
          `facing:${toCall(node) > 0 ? 'bet' : 'none'}`,
        ])
          groups[k] = addTo(groups[k], lossPct, bad)
        const item = { spotId: spot.id, board: rec.board, path: pathKey(node.path), hand: hand.combo }
        const p = { ...p0, asked, groups, review: reviewAfter(p0.review, item, g, asked) }
        const stats = { ...p.stats, [spot.id]: addTo(p.stats[spot.id], lossPct, bad) }
        if (!bad) return { ...p, stats }
        const mistake = {
          spot: rec.spot.name, spotId: spot.id, board: rec.board, path: pathKey(node.path), hand: hand.combo,
          line: lineText(rec, indexNodes(rec), node.path), chose: node.actions[i].label,
          best: node.actions[hand.evs.indexOf(best)].label, lossPct: Math.round(lossPct * 10) / 10, at: Date.now(),
        }
        return { ...p, stats, mistakes: [mistake, ...p.mistakes].slice(0, 200) }
      })
    },
    [question, choice],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      if (e.key === ' ' || e.key === 'Enter') {
        // On a link or a button these keys press it; "Next hand" takes focus after an answer.
        if (e.target instanceof Element && e.target.closest('a, button, summary')) return
        if (choice !== null) {
          e.preventDefault()
          void next()
        }
      } else if (/^[1-9]$/.test(e.key)) answer(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answer, choice, next])

  const toggle = (id: string) =>
    updateProgress((p) => ({ ...p, off: p.off.includes(id) ? p.off.filter((x) => x !== id) : [...p.off, id] }))

  return (
    <div className="grid items-start gap-2 @roomy:split-columns">
      <div className="min-w-0 space-y-2">
        {question ? (
          <QuestionCard q={question} choice={choice} onAnswer={answer} onNext={next} />
        ) : failed ? (
          <ErrorState message={failed} onRetry={() => void next()} />
        ) : note ? (
          <EmptyState title={note} />
        ) : (
          <Skeleton rows={5} label="Dealing a hand" />
        )}
      </div>
      <div className="min-w-0 space-y-2">
        <Panel title="This session">
          <KpiRow
            items={[
              { label: 'Hands', value: session.n },
              { label: 'Lost per hand', value: num(session.n ? session.loss / session.n : undefined), unit: '% of pot' },
            ]}
          />
        </Panel>
        <Panel title="What to drill">
          <div className="space-y-3">
            <Segmented label="Streets" value={streets} onChange={setStreets} options={[{ value: 'all', label: 'All' }, { value: '0', label: 'Flop' }, { value: '1', label: 'Turn' }, { value: '2', label: 'River' }]} />
            <div>
              <Checkbox label="Show my weak spots more often" checked={weak} onChange={(e) => setWeak(e.target.checked)} />
              <Checkbox label="Bring back hands I got wrong" note={progress.review.length > 0 ? `${progress.review.length} waiting` : undefined} checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            </div>
            <fieldset>
              <legend className="group-label mb-1">Spots, {active.length} of {library.length} on</legend>
              <ul>
                {library.map((s) => (
                  <li key={s.id} className="border-t border-border">
                    <Checkbox label={s.name} checked={!progress.off.includes(s.id)} onChange={() => toggle(s.id)} />
                  </li>
                ))}
              </ul>
            </fieldset>
          </div>
        </Panel>
      </div>
    </div>
  )
}

function QuestionCard({ q, choice, onAnswer, onNext }: { q: Question; choice: number | null; onAnswer: (i: number) => void; onNext: () => void }) {
  const { rec, node, hand } = q
  const byPath = useMemo(() => indexNodes(rec), [rec])
  const pos = rec.spot.positions[node.player]
  const call = toCall(node)
  const best = Math.max(...hand.evs)
  const bestAt = hand.evs.indexOf(best)
  const [hover, setHover] = useState<string>()
  const answers = useRef<HTMLDivElement>(null)
  // A new hand: if the keyboard's place went with "Next hand", put it on the answers.
  useEffect(() => {
    if (document.activeElement === document.body) answers.current?.focus({ preventScroll: true })
  }, [q])
  const lossBb = choice === null ? 0 : best - hand.evs[choice]
  const lossPct = (lossBb / node.pot) * 100
  const g = choice === null ? null : grade(hand.strategy[choice], lossPct)
  return (
    <>
      <Panel title={rec.spot.name} note={rec.spot.icm ? 'ICM' : undefined} actions={q.repeat ? <Badge tone="ok">You missed this before</Badge> : undefined}>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div>
            <div className="group-label mb-1">{STREETS[node.street ?? 0]}</div>
            <Cards text={node.board ?? rec.board} size="l" />
          </div>
          <div>
            <div className="group-label mb-1">Your hand, you are {pos}</div>
            <Cards text={hand.combo} size="l" />
          </div>
          <KpiRow
            items={[
              { label: 'Pot', value: num(node.pot, 1), unit: 'bb' },
              ...(call > 0 ? [{ label: 'To call', value: num(call, 1), unit: 'bb' }] : []),
              { label: 'Behind', value: num(stackBehind(rec, node), 1), unit: 'bb' },
            ]}
          />
        </div>
        <div className="mt-4">
          <LineHistory rec={rec} byPath={byPath} path={node.path} hero={node.player} />
        </div>
        <div ref={answers} tabIndex={-1} role="group" aria-label="Your move" className="mt-3 grid gap-2 @compact:flex @compact:flex-wrap">
          {node.actions.map((a, i) => (
            <ChoiceButton key={i} chosen={choice === i} locked={choice !== null} dimmed={choice !== null && choice !== i && i !== bestAt} onClick={() => onAnswer(i)}>
              <ActionSwatch actions={node.actions} index={i} />
              <span className="min-w-0 flex-1 truncate text-left">{a.label}</span>
              {choice !== null && i === bestAt ? (
                <span className="flex items-center gap-1 text-base text-muted-foreground">
                  <Icon name="check" />
                  Best
                </span>
              ) : (
                <kbd className="hidden font-mono text-label text-muted-foreground @compact:inline">{i + 1}</kbd>
              )}
            </ChoiceButton>
          ))}
        </div>
      </Panel>
      {/* Always here, so a screen reader hears the grade when it is written in. */}
      <p aria-live="polite" className="sr-only">
        {choice !== null && g ? `${GRADE_TEXT[g]}. Best was ${node.actions[bestAt].label}.` : ''}
      </p>
      {choice !== null && g && (
        <>
          <Panel
            title={<Badge tone={g}>{GRADE_TEXT[g]}</Badge>}
            actions={
              <Link to="/" search={{ spot: q.spot.id, board: rec.board, path: pathKey(node.path) || undefined, hand: handClass(hand.combo) }} className="link inline-flex h-row items-center">
                Open in Study
              </Link>
            }
          >
            <p>
              The solver plays {node.actions[choice].label.toLowerCase()} <Num>{pct(hand.strategy[choice])}</Num> of the time with this hand.{' '}
              {lossBb >= 0.005 ? (
                <>
                  It gives up <Num>{num(lossBb)} bb</Num>, <Num>{num(lossPct, 1)}%</Num> of the pot, against the best option.
                </>
              ) : (
                'Nothing is given up.'
              )}
            </p>
            <div className="mt-3">
              <Table caption="How the solver plays this hand">
                <thead>
                  <tr>
                    <Th>Action</Th>
                    <Th className="hidden pl-3 @compact:table-cell"><span className="sr-only">Share</span></Th>
                    <Th num>How often</Th>
                    <Th num>Cost, bb</Th>
                  </tr>
                </thead>
                <tbody>
                  {node.actions.map((a, i) => (
                    <tr key={i}>
                      <Td>
                        <span className="flex items-center gap-2">
                          <ActionSwatch actions={node.actions} index={i} />
                          <span className={i === choice ? 'font-semibold' : undefined}>{a.label}</span>
                          {i === choice && <span className="text-muted-foreground">you</span>}
                        </span>
                      </Td>
                      <Td className="hidden w-full pl-3 @compact:table-cell">
                        <StrategyBar actions={node.actions} freq={hand.strategy.map((p, k) => (k === i ? p : 0))} />
                      </Td>
                      <Td num>{pct(hand.strategy[i])}</Td>
                      <Td num>{hand.evs[i] >= best - 0.005 ? 'best' : num(best - hand.evs[i])}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <Button variant="primary" size="touch" autoFocus onClick={onNext} className="mt-4 w-full @compact:w-auto">
              Next hand
              <kbd className="hidden font-mono text-label @compact:inline">space</kbd>
            </Button>
          </Panel>
          <Panel title={`${pos}'s whole range here`}>
            <div className="mx-auto max-w-grid">
              <Readout node={node} cls={hover} />
              <RangeGrid node={node} selected={handClass(hand.combo)} onHover={setHover} />
            </div>
          </Panel>
        </>
      )}
    </>
  )
}
