import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RangeGrid, type GridView } from '@/components/charts/range-grid'
import { Readout } from '@/components/charts/readout'
import { ActionSwatch, StrategyBar } from '@/components/charts/strategy-bar'
import { Badge } from '@/components/ui/badge'
import { Button, ChoiceButton } from '@/components/ui/button'
import { Field, Select } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { KpiRow } from '@/components/ui/kpi'
import { Num } from '@/components/ui/num'
import { Panel } from '@/components/ui/panel'
import { Cards } from '@/components/ui/playing-card'
import { Segmented } from '@/components/ui/segmented'
import { EmptyState } from '@/components/ui/states'
import { Table, Td, Th } from '@/components/ui/table'
import { preflopGamesQuery, preflopQuery } from '@/lib/api'
import { num } from '@/lib/format'
import { GRADE_TEXT, byClass, grade, pct, pickWeighted, rangeSummary } from '@/lib/poker'
import { asTreeNode, classAt, comboOf, endText, lineOf, nodeAt, owed, type PreflopGame, type PreflopNode, type PreflopRecord } from '@/lib/preflop'
import { addTo, updateProgress } from '@/lib/progress'
import type { TreeNode } from '@/lib/types'

const route = getRouteApi('/preflop')
const parse = (text?: string) => (text ? text.split('-').map(Number).filter(Number.isInteger) : [])

export function PreflopPage() {
  const { data: games } = useSuspenseQuery(preflopGamesQuery)
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const go = (change: Partial<typeof search>) => void navigate({ search: (s) => ({ ...s, ...change }), replace: true })
  const game = games.find((g) => g.id === search.game) ?? games[0]
  if (!game) return <EmptyState title="No preflop charts yet.">Run build_ranges.py, then reload.</EmptyState>
  const drill = search.drill === '1'
  return (
    <div className="space-y-2">
      <div className="panel-surface flex flex-wrap items-end gap-3 p-3">
        <div className="min-w-0 flex-1 basis-sentence">
          <Field label="Game">
            <Select value={game.id} onChange={(e) => go({ game: e.target.value, path: undefined, hand: undefined })}>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}{g.icm ? ' (ICM)' : ''}: {g.positions.join(', ')}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Segmented label="Mode" value={drill ? 'drill' : 'charts'} onChange={(v) => go({ drill: v === 'drill' ? '1' : undefined })} options={[{ value: 'charts', label: 'Charts' }, { value: 'drill', label: 'Drill' }]} />
      </div>
      <Loaded key={game.id} game={game} drill={drill} path={parse(search.path)} hand={search.hand} onPath={(p) => go({ path: p.length ? p.join('-') : undefined })} onHand={(h) => go({ hand: h })} />
    </div>
  )
}

function Loaded({ game, drill, path, hand, onPath, onHand }: { game: PreflopGame; drill: boolean; path: number[]; hand?: string; onPath: (p: number[]) => void; onHand: (h: string) => void }) {
  const { data: rec } = useSuspenseQuery(preflopQuery(game.id))
  const source = `Solved to within ${num(rec.solve.gap_bb)} bb by ${rec.solver.name} ${rec.solver.version}. Only ${rec.positions.join(', ')} are in the game: earlier seats have folded.`
  return drill ? <Drill rec={rec} source={source} /> : <Charts rec={rec} path={path} hand={hand} onPath={onPath} onHand={onHand} source={source} />
}

function Charts({ rec, path, hand, onPath, onHand, source }: { rec: PreflopRecord; path: number[]; hand?: string; onPath: (p: number[]) => void; onHand: (h: string) => void; source: string }) {
  const [view, setView] = useState<GridView>('strategy')
  const [hover, setHover] = useState<string>()
  const node = nodeAt(rec, path)
  const shown = useMemo(() => (node ? asTreeNode(node) : undefined), [node])
  const line = lineOf(rec, path)
  const last = nodeAt(rec, path.slice(0, -1))?.actions[path[path.length - 1]]
  return (
    <div className="space-y-2">
      <nav aria-label="Line so far" className="panel-surface flex flex-wrap items-center gap-1 p-2">
        <Button onClick={() => onPath([])}>Start</Button>
        {line.map((text, i) => (
          <span key={i} className="flex items-center gap-1">
            <span className="text-muted-foreground">
              <Icon name="right" />
            </span>
            <Button onClick={() => onPath(path.slice(0, i + 1))}>{text}</Button>
          </span>
        ))}
        {path.length === 0 && <span className="ml-2 text-muted-foreground">Follow an action to move down the tree.</span>}
        <Button variant="ghost" aria-disabled={path.length === 0} onClick={() => path.length > 0 && onPath(path.slice(0, -1))} className="ml-auto">
          <Icon name="back" />
          Back
        </Button>
      </nav>
      {node && shown ? (
        <div className="grid items-start gap-2 @roomy:split-columns">
          <Panel
            title={`${node.actor} to act`}
            note="Preflop"
            actions={<Segmented label="Grid shows" value={view} onChange={setView} options={[{ value: 'strategy', label: 'Strategy' }, { value: 'ev', label: 'EV' }]} />}
            footer={source}
          >
            <div className="mx-auto max-w-grid">
              <Readout node={shown} cls={hover} equity={false} />
              <RangeGrid node={shown} view={view} selected={hand} onSelect={onHand} onHover={setHover} />
              <p className="mt-2 text-muted-foreground">
                {view === 'strategy'
                  ? 'Each square is split by how the solver plays that hand. A shorter fill means the hand gets here less often.'
                  : 'What each hand wins or loses over the whole hand, in big blinds, counting any blind already posted.'}
              </p>
            </div>
          </Panel>
          <div className="min-w-0 space-y-2">
            <Decision rec={rec} node={node} shown={shown} onAct={(i) => onPath([...path, i])} />
            <HandDetail node={shown} cls={hand} />
          </div>
        </div>
      ) : (
        <Panel title="End of this line" footer={source}>
          <EmptyState bare title={endText(last?.after ?? 'action')}>
            <button type="button" className="link" onClick={() => onPath(path.slice(0, -1))}>
              Go back one step
            </button>
          </EmptyState>
        </Panel>
      )}
    </div>
  )
}

function Decision({ rec, node, shown, onAct }: { rec: PreflopRecord; node: PreflopNode; shown: TreeNode; onAct: (i: number) => void }) {
  const sum = useMemo(() => rangeSummary(shown), [shown])
  return (
    <Panel title="Whole range" footer={`Play gets here ${pct(node.prob, node.prob < 0.1 ? 1 : 0)} of the time`}>
      <KpiRow
        items={[
          { label: 'Pot', value: num(node.pot, 1), unit: 'bb' },
          { label: 'To call', value: num(owed(rec, node), 1), unit: 'bb' },
          { label: 'EV', value: num(sum.ev), unit: 'bb' },
        ]}
      />
      <StrategyBar actions={shown.actions} freq={sum.freq} className="mt-3" />
      <div className="group-label mt-3 mb-1">Follow an action</div>
      <ul>
        {shown.actions.map((a, i) => (
          <li key={i} className="border-t border-border">
            <button type="button" onClick={() => onAct(i)} className="flex h-row w-full items-center gap-2 px-1 text-left hover:bg-panel-raised">
              <ActionSwatch actions={shown.actions} index={i} />
              <span className="min-w-0 flex-1 truncate font-medium">{a.label}</span>
              <span className="tabular font-mono">{pct(sum.freq[i], 1)}</span>
              <span className="text-muted-foreground">
                <Icon name="right" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function HandDetail({ node, cls }: { node: TreeNode; cls?: string }) {
  const cell = useMemo(() => (cls ? byClass(node).get(cls) : undefined), [node, cls])
  if (!cell)
    return (
      <Panel title="Hand detail">
        <p className="text-muted-foreground">{cls ? `${cls} does not get here.` : 'Choose a hand in the grid to see how it is played.'}</p>
      </Panel>
    )
  const hand = cell.hands[0]
  const best = Math.max(...hand.evs)
  return (
    <Panel title={<span className="font-mono">{cell.cls}</span>} note={<Num>EV {num(cell.ev)} bb</Num>}>
      <AnswerTable actions={node.actions} strategy={hand.strategy} evs={hand.evs} best={best} caption={`How the solver plays ${cell.cls}`} />
    </Panel>
  )
}

function AnswerTable({ actions, strategy, evs, best, chosen, caption }: { actions: TreeNode['actions']; strategy: number[]; evs: number[]; best: number; chosen?: number; caption: string }) {
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          <Th>Action</Th>
          <Th num>How often</Th>
          <Th num>Cost, bb</Th>
        </tr>
      </thead>
      <tbody>
        {actions.map((a, i) => (
          <tr key={i}>
            <Td>
              <span className="flex items-center gap-2">
                <ActionSwatch actions={actions} index={i} />
                <span className={i === chosen ? 'font-semibold' : undefined}>{a.label}</span>
                {i === chosen && <span className="text-muted-foreground">you</span>}
              </span>
            </Td>
            <Td num>{pct(strategy[i])}</Td>
            <Td num>{evs[i] >= best - 0.005 ? 'best' : num(best - evs[i])}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

interface Question {
  node: PreflopNode
  index: number // the hand, in the solver's order
  cards: string
}

/** A decision that comes up often, and a hand that has a real choice there. */
function deal(rec: PreflopRecord): Question {
  const node = pickWeighted(rec.nodes, (n) => n.prob)
  const hands = node.reach.map((reach, i) => ({ i, reach })).filter((h) => h.reach >= 0.05)
  const { i } = pickWeighted(hands, (h) => h.reach * (0.3 + 1 - Math.max(...node.actions.map((_, a) => node.strategy[a][h.i]))))
  return { node, index: i, cards: comboOf(classAt(i), true) }
}

function Drill({ rec, source }: { rec: PreflopRecord; source: string }) {
  const [q, setQ] = useState(() => deal(rec))
  const [choice, setChoice] = useState<number | null>(null)
  const [session, setSession] = useState({ n: 0, loss: 0 })
  const answers = useRef<HTMLDivElement>(null)
  const { node, index } = q
  const shown = useMemo(() => asTreeNode(node), [node])
  const strategy = node.actions.map((_, a) => node.strategy[a][index])
  const evs = node.actions.map((_, a) => node.evs[a][index])
  const best = Math.max(...evs)
  const bestAt = evs.indexOf(best)
  const lossBb = choice === null ? 0 : best - evs[choice]
  const lossPct = (lossBb / node.pot) * 100
  const g = choice === null ? null : grade(strategy[choice], lossPct)
  const line = lineOf(rec, node.path)

  const next = useCallback(() => {
    setChoice(null)
    setQ(deal(rec))
  }, [rec])
  const answer = useCallback(
    (i: number) => {
      if (choice !== null || i >= node.actions.length) return
      const loss = ((best - evs[i]) / node.pot) * 100
      setChoice(i)
      setSession((s) => ({ n: s.n + 1, loss: s.loss + loss }))
      const bad = grade(strategy[i], loss) === 'bad'
      updateProgress((p) => ({ ...p, groups: { ...p.groups, 'street:pre': addTo(p.groups['street:pre'], loss, bad) } }))
    },
    // The question's own figures change only with q.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [choice, q],
  )
  useEffect(() => {
    if (document.activeElement === document.body) answers.current?.focus({ preventScroll: true })
  }, [q])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      if (e.key === ' ' || e.key === 'Enter') {
        if (e.target instanceof Element && e.target.closest('a, button, summary')) return
        if (choice !== null) {
          e.preventDefault()
          next()
        }
      } else if (/^[1-9]$/.test(e.key)) answer(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answer, choice, next])

  return (
    <div className="grid items-start gap-2 @roomy:split-columns">
      <div className="min-w-0 space-y-2">
        <Panel title={rec.name} note={rec.icm ? 'ICM' : undefined} footer={source}>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            <div>
              <div className="group-label mb-1">Your hand, you are {node.actor}</div>
              <Cards text={q.cards} size="l" />
            </div>
            <KpiRow
              items={[
                { label: 'Pot', value: num(node.pot, 1), unit: 'bb' },
                { label: 'To call', value: num(owed(rec, node), 1), unit: 'bb' },
                { label: 'Stacks', value: rec.stack, unit: 'bb' },
              ]}
            />
          </div>
          <p className="mt-4">
            {line.length ? `${line.join(', ')}. ` : 'Nobody has acted yet. '}
            <span className="font-semibold">Your move.</span>
          </p>
          <div ref={answers} tabIndex={-1} role="group" aria-label="Your move" className="mt-3 grid gap-2 @compact:flex @compact:flex-wrap">
            {shown.actions.map((a, i) => (
              <ChoiceButton key={i} chosen={choice === i} locked={choice !== null} dimmed={choice !== null && choice !== i && i !== bestAt} onClick={() => answer(i)}>
                <ActionSwatch actions={shown.actions} index={i} />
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
        <p aria-live="polite" className="sr-only">
          {choice !== null && g ? `${GRADE_TEXT[g]}. Best was ${node.actions[bestAt].label}.` : ''}
        </p>
        {choice !== null && g && (
          <>
            <Panel title={<Badge tone={g}>{GRADE_TEXT[g]}</Badge>}>
              <p>
                The solver plays {node.actions[choice].label.toLowerCase()} <Num>{pct(strategy[choice])}</Num> of the time with this hand.{' '}
                {lossBb >= 0.005 ? (
                  <>
                    It gives up <Num>{num(lossBb)} bb</Num> against the best option.
                  </>
                ) : (
                  'Nothing is given up.'
                )}
              </p>
              <div className="mt-3">
                <AnswerTable actions={shown.actions} strategy={strategy} evs={evs} best={best} chosen={choice} caption="How the solver plays this hand" />
              </div>
              <Button variant="primary" size="touch" autoFocus onClick={next} className="mt-4 w-full @compact:w-auto">
                Next hand
              </Button>
            </Panel>
            <Panel title={`${node.actor}'s whole range here`}>
              <div className="mx-auto max-w-grid">
                <Readout node={shown} equity={false} />
                <RangeGrid node={shown} selected={classAt(index)} />
              </div>
            </Panel>
          </>
        )}
      </div>
      <Panel title="This session">
        <KpiRow
          items={[
            { label: 'Hands', value: session.n },
            { label: 'Lost per hand', value: num(session.n ? session.loss / session.n : undefined), unit: '% of pot' },
          ]}
        />
      </Panel>
    </div>
  )
}
