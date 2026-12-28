import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { RangeGrid, type GridView } from '@/components/charts/range-grid'
import { Readout } from '@/components/charts/readout'
import { ActionLegend, ActionSwatch, StrategyBar } from '@/components/charts/strategy-bar'
import { ToneMark } from '@/components/ui/badge'
import { Button, ConfirmButton } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { KpiRow } from '@/components/ui/kpi'
import { Num } from '@/components/ui/num'
import { startingStack, wizardLink, type WizardLink } from '@/lib/wizard-link'
import { Panel } from '@/components/ui/panel'
import { Cards, PlayingCard } from '@/components/ui/playing-card'
import { Segmented } from '@/components/ui/segmented'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states'
import { Table, Td, Th } from '@/components/ui/table'
import { libraryQuery, recordQuery } from '@/lib/api'
import { cn } from '@/lib/cn'
import { num, signed } from '@/lib/format'
import { groupedFrequencies, removeComparison, saveComparison, useComparisons } from '@/lib/compare'
import { isHandType, typeBreakdown } from '@/lib/handtype'
import {
  STREETS, byClass, cardsAfter, indexNodes, isPassive, lineSteps, lineText, parsePath, pathKey, pct, rangeSummary,
  stackBehind, toCall,
} from '@/lib/poker'
import type { LibrarySpot, SolvedRecord, Step, TreeNode } from '@/lib/types'

const route = getRouteApi('/')

export function StudyPage() {
  const { data: library } = useSuspenseQuery(libraryQuery)
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const spot = library.find((s) => s.id === search.spot) ?? library[0]
  const board = spot?.boards.includes(search.board ?? '') ? search.board! : spot?.boards[0]
  const record = useQuery({ ...recordQuery(spot?.id ?? '', board ?? ''), enabled: Boolean(spot && board) })

  if (!spot || !board) return <EmptyState title="No solved flops yet.">Run build_library.py, then reload.</EmptyState>
  const go = (next: Partial<typeof search>) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })

  return (
    <div className="space-y-2">
      <SpotPicker library={library} spot={spot} board={board} onSpot={(id) => go({ spot: id, board: undefined, path: undefined })} onBoard={(b) => go({ board: b, path: undefined })} />
      {record.isPending ? (
        <Skeleton rows={8} label="Loading the solution" />
      ) : record.isError ? (
        <ErrorState message={record.error.message} onRetry={() => void record.refetch()} />
      ) : (
        <Browser rec={record.data} spotId={spot.id} path={parsePath(search.path)} hand={search.hand} type={search.type} onPath={(p) => go({ path: p.length ? pathKey(p) : undefined })} onHand={(h) => go({ hand: h })} onType={(t) => go({ type: t })} />
      )}
    </div>
  )
}

function SpotPicker({ library, spot, board, onSpot, onBoard }: { library: LibrarySpot[]; spot: LibrarySpot; board?: string; onSpot: (id: string) => void; onBoard: (b: string) => void }) {
  const groups = [
    { label: 'Cash', spots: library.filter((s) => s.format === 'cash') },
    { label: 'Tournament', spots: library.filter((s) => s.format !== 'cash') },
  ]
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    strip.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [board, spot.id])
  return (
    <section aria-label="Spot and flop" className="panel-surface flex flex-col gap-3 p-3 @roomy:flex-row">
      <div className="shrink-0 @roomy:w-side">
      <Field label="Spot">
        <Select value={spot.id} onChange={(e) => onSpot(e.target.value)}>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.spots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      </div>
      <div className="min-w-0 flex-1">
        <div className="group-label mb-1" id="flop-label">
          Flop, {spot.boards.length} solved
        </div>
        <div ref={strip} role="group" aria-labelledby="flop-label" className="scroll-fade flex h-row items-center gap-1">
          {spot.boards.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onBoard(b)}
              aria-pressed={b === board}
              className="pressable-row flex h-row shrink-0 items-center px-1"
            >
              <Cards text={b} size="s" />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function Browser({ rec, spotId, path, hand, type, onPath, onHand, onType }: { rec: SolvedRecord; spotId: string; path: Step[]; hand?: string; type?: string; onPath: (p: Step[]) => void; onHand: (h: string) => void; onType: (t: string | undefined) => void }) {
  const byPath = useMemo(() => indexNodes(rec), [rec])
  const [view, setView] = useState<GridView>('strategy')
  const [hover, setHover] = useState<string>()
  const node = byPath.get(pathKey(path))
  const steps = lineSteps(rec, byPath, path)
  const nextCards = node ? [] : cardsAfter(rec, path)
  const street = path.filter((p) => typeof p === 'string').length
  const board = node?.board ?? rec.board
  // With a hand type chosen, the grid keeps only the combos of that type.
  const shown = useMemo(
    () => (node && type ? { ...node, hands: node.hands.filter((h) => isHandType(h.combo, board, type)) } : node),
    [node, type, board],
  )
  const source = `Solved to ${num(rec.solve.exploit_pct)}% of the pot by ${rec.solver.name} ${rec.solver.version}${rec.spot.tree_note ? `. ${rec.spot.tree_note[0].toUpperCase()}${rec.spot.tree_note.slice(1)}` : ''}`

  return (
    <div className="space-y-2">
      <nav aria-label="Line so far" className="panel-surface flex flex-wrap items-center gap-1 p-2">
        <Button onClick={() => onPath([])} aria-label="Back to the flop" tight>
          <Cards text={rec.board} size="s" />
        </Button>
        {steps.map((s) => (
          <span key={s.upTo} className="flex items-center gap-1">
            <span className="text-muted-foreground">
              <Icon name="right" />
            </span>
            <Button onClick={() => onPath(path.slice(0, s.upTo))} tight={Boolean(s.card)}>
              {s.card ? <PlayingCard card={s.card} size="s" /> : s.text}
            </Button>
          </span>
        ))}
        {path.length === 0 && <span className="ml-2 text-muted-foreground">Follow an action to move down the tree.</span>}
        {/* Always there, so pressing it at the first step does not drop the keyboard's place. */}
        <Button variant="ghost" aria-disabled={path.length === 0} onClick={() => path.length > 0 && onPath(path.slice(0, -1))} className="ml-auto">
          <Icon name="back" />
          Back
        </Button>
      </nav>

      {node && shown ? (
        <div className="grid items-start gap-2 @roomy:split-columns">
          <Panel
            title={`${rec.spot.positions[node.player]} to act`}
            note={STREETS[street]}
            actions={<Segmented label="Grid shows" value={view} onChange={setView} options={[{ value: 'strategy', label: 'Strategy' }, { value: 'ev', label: 'EV' }, { value: 'equity', label: 'Equity' }]} />}
            footer={source}
          >
            <div className="mx-auto max-w-grid">
              <Readout node={shown} cls={hover} type={type} />
              <RangeGrid node={shown} view={view} selected={hand} onSelect={onHand} onHover={setHover} />
              <p className="mt-2 text-muted-foreground">
                {type ? (
                  <>
                    Showing only <span className="font-medium text-foreground">{type.toLowerCase()}</span>.{' '}
                    <button type="button" className="link" onClick={() => onType(undefined)}>
                      Show every hand
                    </button>
                  </>
                ) : view === 'strategy' ? (
                  'Each square is split by how the solver plays that hand. A shorter fill means the hand gets here less often.'
                ) : view === 'ev' ? (
                  'What each hand is worth here, in big blinds.'
                ) : (
                  'How often each hand wins at showdown against the other range.'
                )}
              </p>
            </div>
          </Panel>
          <div className="min-w-0 space-y-2">
            <NodePanel rec={rec} node={node} onAct={(i) => onPath([...path, i])} />
            <HandPanel node={shown} cls={hand} />
            <TypesPanel node={node} board={board} type={type} onType={onType} />
            <ComparePanel rec={rec} spotId={spotId} node={node} line={lineText(rec, byPath, path)} link={wizardLink(rec.spot, startingStack(spotId), rec.board, path, byPath)} />
          </div>
        </div>
      ) : (
        <Panel title={nextCards.length ? `Choose the ${STREETS[street + 1]?.toLowerCase()} card` : 'End of this line'} footer={source}>
          {nextCards.length ? (
            <>
              <div className="flex flex-wrap gap-2">
                {nextCards.map((c) => (
                  <button key={c} type="button" onClick={() => onPath([...path, c])} className="rounded-panel">
                    <PlayingCard card={c} size="l" />
                  </button>
                ))}
              </div>
              <p className="mt-3 text-muted-foreground">Only sampled cards and cards from your own hands are stored. Import a hand to add its turn and river.</p>
              <RunoutReport rec={rec} byPath={byPath} path={path} cards={nextCards} onPath={onPath} />
            </>
          ) : (
            <EmptyState bare title={endReason(byPath, path, street)}>
              <button type="button" className="link" onClick={() => onPath(path.slice(0, -1))}>
                Go back one step
              </button>
            </EmptyState>
          )}
        </Panel>
      )}
    </div>
  )
}

function endReason(byPath: Map<string, TreeNode>, path: Step[], street: number): string {
  const last = path[path.length - 1]
  const parent = byPath.get(pathKey(path.slice(0, -1)))
  const kind = parent && typeof last === 'number' ? parent.actions[last]?.kind : undefined
  if (kind === 'fold') return 'The hand ends with a fold.'
  if (street === 2) return 'Showdown.'
  if (kind === 'call' && parent && !isPassive(parent.actions[parent.actions.length - 1].kind) && /all-in/i.test(parent.actions.map((a) => a.label).join(' ')))
    return 'Both players may be all-in here, or the next card is not stored for this line.'
  return 'The next card is not stored for this line yet.'
}

function NodePanel({ rec, node, onAct }: { rec: SolvedRecord; node: TreeNode; onAct: (i: number) => void }) {
  const sum = useMemo(() => rangeSummary(node), [node])
  const call = toCall(node)
  return (
    <Panel title="Whole range" footer={`${num(sum.combos, 0)} combos get here`}>
      <KpiRow
        items={[
          { label: 'Pot', value: num(node.pot, 1), unit: 'bb' },
          { label: call > 0 ? 'To call' : 'Behind', value: num(call > 0 ? call : stackBehind(rec, node), 1), unit: 'bb' },
          { label: 'EV', value: num(sum.ev), unit: 'bb' },
          { label: 'Equity', value: num(sum.eq * 100, 0), unit: '%' },
        ]}
      />
      <StrategyBar actions={node.actions} freq={sum.freq} className="mt-3" />
      <div className="group-label mt-3 mb-1">Follow an action</div>
      <ul>
        {node.actions.map((a, i) => (
          <li key={i} className="border-t border-border">
            <button type="button" onClick={() => onAct(i)} className="flex h-row w-full items-center gap-2 px-1 text-left hover:bg-panel-raised">
              <ActionSwatch actions={node.actions} index={i} />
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

function HandPanel({ node, cls }: { node: TreeNode; cls?: string }) {
  const cell = useMemo(() => (cls ? byClass(node).get(cls) : undefined), [node, cls])
  if (!cell)
    return (
      <Panel title="Hand detail">
        <p className="text-muted-foreground">{cls ? `${cls} is not in the range here.` : 'Choose a hand in the grid to see each of its combos.'}</p>
      </Panel>
    )
  return (
    <Panel title={<span className="font-mono">{cell.cls}</span>} note={<Num>EV {num(cell.ev)} bb, equity {pct(cell.eq)}</Num>}>
      <div className="mb-2">
        <ActionLegend actions={node.actions} />
      </div>
      <Table caption={`Each combo of ${cell.cls}`}>
        <thead>
          <tr>
            <Th>Combo</Th>
            <Th className="pl-2">Strategy</Th>
            <Th num>EV, bb</Th>
          </tr>
        </thead>
        <tbody>
          {cell.hands.map((h) => (
            <tr key={h.combo}>
              <Td><Cards text={h.combo} size="s" /></Td>
              <Td className="w-full pl-2">
                <StrategyBar actions={node.actions} freq={h.strategy} />
                <div className="tabular mt-1 font-mono text-label text-muted-foreground">
                  {node.actions.map((_, i) => (h.strategy[i] >= 0.005 ? pct(h.strategy[i]) : null)).filter(Boolean).join(' / ')}
                </div>
              </Td>
              <Td num>{num(h.ev)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}

/** The range split by hand type: how much of it each type is, and how that type is played. */
function TypesPanel({ node, board, type, onType }: { node: TreeNode; board: string; type?: string; onType: (t: string | undefined) => void }) {
  const rows = useMemo(() => typeBreakdown(node, board), [node, board])
  return (
    <Panel title="By hand type" note="share of range">
      <div className="mb-2">
        <ActionLegend actions={node.actions} />
      </div>
      <ul>
        {rows.map((r, i) => (
          <li key={r.type} className={cn(r.draw && !rows[i - 1]?.draw && 'mt-2 border-t border-border pt-2')}>
            <button
              type="button"
              onClick={() => onType(type === r.type ? undefined : r.type)}
              aria-pressed={type === r.type}
              aria-label={`${r.type}, ${pct(r.share)} of the range: ` + node.actions.map((a, k) => `${a.label} ${pct(r.strategy[k])}`).join(', ')}
              className="pressable-row flex h-row w-full items-center gap-2 px-1 text-left"
            >
              <span className="w-1/2 shrink-0 truncate">{r.type}</span>
              <StrategyBar actions={node.actions} freq={r.strategy} className="min-w-0 flex-1" />
              <span className="tabular w-figure shrink-0 text-right font-mono text-muted-foreground">{pct(r.share)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-label text-muted-foreground">Draws are counted on top of the made hand. Choose a type to show only those hands in the grid.</p>
    </Panel>
  )
}

/** How the first decision on the next street changes with the card that comes. */
function RunoutReport({ rec, byPath, path, cards, onPath }: { rec: SolvedRecord; byPath: Map<string, TreeNode>; path: Step[]; cards: string[]; onPath: (p: Step[]) => void }) {
  const rows = cards
    .map((card) => ({ card, node: byPath.get(pathKey([...path, card])) }))
    .filter((r): r is { card: string; node: TreeNode } => Boolean(r.node))
    .map((r) => ({ ...r, sum: rangeSummary(r.node) }))
  if (!rows.length) return null
  const passive = (r: (typeof rows)[number]) => r.sum.freq.reduce((t, f, i) => t + (isPassive(r.node.actions[i].kind) ? f : 0), 0)
  rows.sort((a, b) => passive(a) - passive(b))
  return (
    <div className="mt-4">
      <h3 className="mb-2 font-semibold">By card, {rec.spot.positions[rows[0].node.player]} acting first</h3>
      <ActionLegend actions={rows[0].node.actions} />
      <div className="mt-2">
        <Table caption="The first decision on each card">
          <thead>
            <tr>
              <Th>Card</Th>
              <Th className="pl-2">Strategy</Th>
              <Th num>Bets</Th>
              <Th num>Equity</Th>
              <Th num>EV, bb</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.card}>
                <Td>
                  <Button tight onClick={() => onPath([...path, r.card])}>
                    <PlayingCard card={r.card} size="s" />
                  </Button>
                </Td>
                <Td className="w-full pl-2"><StrategyBar actions={r.node.actions} freq={r.sum.freq} /></Td>
                <Td num>{pct(1 - passive(r))}</Td>
                <Td num>{pct(r.sum.eq)}</Td>
                <Td num>{num(r.sum.ev)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  )
}

/** Type in what another solver shows for this decision, to see how far apart the two are. */
const REACH = {
  here: 'Opens this decision in their nearest game: six-handed, with the earlier seats folding.',
  earlier: 'Opens the last decision before a bet, because their bet sizes are not ours. Follow the line from there.',
  preflop: 'Opens before the first raise whose size may not be in their tree. Follow the line from there.',
}

/** A link to follow by hand, to read their numbers off and type them in below. */
function WizardLinkRow({ link }: { link: WizardLink }) {
  return (
    <p className="mb-2 px-2 text-label text-muted-foreground">
      <a href={link.href} target="_blank" rel="noopener noreferrer" className="link text-value">
        Open in GTO Wizard
      </a>
      <span className="sr-only"> (opens in a new tab)</span>
      <br />
      {REACH[link.reach]}
    </p>
  )
}

function ComparePanel({ rec, spotId, node, line, link }: { rec: SolvedRecord; spotId: string; node: TreeNode; line: string; link?: WizardLink }) {
  const key = `${spotId}|${rec.board}|${pathKey(node.path)}`
  const saved = useComparisons().find((c) => c.key === key)
  const ours = useMemo(() => groupedFrequencies(node), [node])
  const [open, setOpen] = useState(false)
  const [closed, setClosed] = useState(false) // just closed: its button takes the focus back
  const [source, setSource] = useState('')
  const [theirs, setTheirs] = useState<string[]>([])
  useEffect(() => {
    setOpen(false)
    setClosed(false)
    setSource(saved?.source ?? '')
    setTheirs(ours.map((o) => { const r = saved?.rows.find((x) => x.label === o.label); return r ? (r.theirs * 100).toFixed(1) : '' }))
    // Reset when moving to another decision; "saved" is read fresh then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const numbers = theirs.map((t) => Number(t.replace(',', '.')))
  const total = numbers.reduce((a, b) => a + b, 0)
  const ready = theirs.every((t, i) => t.trim() !== '' && Number.isFinite(numbers[i])) && Math.abs(total - 100) <= 2

  if (!open && !saved)
    return (
      <div className="flex flex-col items-start gap-2">
        <Button variant="ghost" autoFocus={closed} onClick={() => setOpen(true)}>
          Compare this decision with another solver
        </Button>
        {link && <WizardLinkRow link={link} />}
      </div>
    )
  return (
    <Panel title="Against another solver" actions={saved && !open ? <Button variant="ghost" autoFocus={closed} onClick={() => setOpen(true)}>Edit</Button> : undefined} footer={saved?.source && !open ? `Theirs: ${saved.source}` : undefined}>
      {link && <WizardLinkRow link={link} />}
      <Table caption="Our whole-range frequencies against another solver's">
        <thead>
          <tr>
            <Th>Action</Th>
            <Th num>Ours, %</Th>
            <Th num>Theirs, %</Th>
            <Th num>Gap, points</Th>
          </tr>
        </thead>
        <tbody>
          {ours.map((o, i) => {
            const t = open ? numbers[i] / 100 : saved?.rows.find((x) => x.label === o.label)?.theirs
            const known = t !== undefined && Number.isFinite(t) && (!open || theirs[i]?.trim() !== '')
            const gap = known ? (o.ours - t!) * 100 : null
            return (
              <tr key={o.label}>
                <Td>{o.label}</Td>
                <Td num>{num(o.ours * 100, 1)}</Td>
                <Td num>
                  {open ? (
                    <Input inputMode="decimal" aria-label={`${o.label}, their %`} value={theirs[i] ?? ''} onChange={(e) => setTheirs(theirs.map((x, k) => (k === i ? e.target.value : x)))} autoFocus={i === 0} figure className="w-figure-field" />
                  ) : num(known ? t! * 100 : undefined, 1)}
                </Td>
                <Td num>
                  <GapFigure gap={gap} />
                </Td>
              </tr>
            )
          })}
        </tbody>
      </Table>
      {open && (
        <div className="mt-3 space-y-3">
          <Field label="Where their numbers are from (optional)">
            <Input value={source} onChange={(e) => setSource(e.target.value)} />
          </Field>
          {!ready && theirs.some((t) => t.trim()) && <p className="text-muted-foreground">Their percentages should add up to 100. They add up to {num(total, 0)}.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={!ready} onClick={() => { saveComparison({ key, spotId, spot: rec.spot.name, board: rec.board, path: pathKey(node.path), line, source: source.trim(), rows: ours.map((o, i) => ({ ...o, theirs: numbers[i] / 100 })), at: Date.now() }); setOpen(false); setClosed(true) }}>
              Save reading
            </Button>
            <Button variant="ghost" onClick={() => { setOpen(false); setClosed(true) }}>Cancel</Button>
            {saved && <ConfirmButton label="Remove reading" confirmLabel="Remove this reading" onConfirm={() => removeComparison(key)} />}
          </div>
        </div>
      )}
      <p className="mt-2 text-label text-muted-foreground">Gap is ours minus theirs. Type their whole-range percentages by hand, with all bet sizes added together. Match the stacks, positions and flop first.</p>
    </Panel>
  )
}

/** A gap in percentage points, signed; marked when it is wide enough to want a look. */
export function GapFigure({ gap }: { gap: number | null }) {
  if (gap === null) return <>–</>
  const wide = Math.abs(gap) > 10 ? 'bad' : Math.abs(gap) > 5 ? 'ok' : 'off'
  return (
    <span className="inline-flex items-center gap-2">
      <ToneMark tone={wide} />
      {wide !== 'off' && <span className="sr-only">{wide === 'bad' ? 'Over 10 points apart:' : 'Over 5 points apart:'}</span>}
      {signed(gap)}
    </span>
  )
}
