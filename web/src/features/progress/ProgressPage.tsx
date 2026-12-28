import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ConfirmButton } from '@/components/ui/button'
import { KpiRow } from '@/components/ui/kpi'
import { Num } from '@/components/ui/num'
import { Panel } from '@/components/ui/panel'
import { Cards } from '@/components/ui/playing-card'
import { EmptyState } from '@/components/ui/states'
import { Table, Td, Th } from '@/components/ui/table'
import { libraryQuery } from '@/lib/api'
import { num, signed } from '@/lib/format'
import { MADE_TYPES } from '@/lib/handtype'
import { STREETS, handClass } from '@/lib/poker'
import { updateProgress, useProgress, type Stat as Tally } from '@/lib/progress'

const perHand = (s: Tally) => num(s.lossPct / s.n)

export function ProgressPage() {
  const { data: library } = useSuspenseQuery(libraryQuery)
  const progress = useProgress()
  const rows = library.map((s) => ({ spot: s, stat: progress.stats[s.id] })).filter((r) => r.stat)
  const total = rows.reduce((t, r) => ({ n: t.n + r.stat.n, loss: t.loss + r.stat.lossPct, bad: t.bad + r.stat.bad }), { n: 0, loss: 0, bad: 0 })
  if (!total.n)
    return (
      <EmptyState title="No drills yet.">
        Answer a few hands in the <Link to="/trainer" className="link">Trainer</Link> and your results show up here.
      </EmptyState>
    )
  const named = (prefix: string, label: (key: string) => string, order?: readonly string[]) =>
    Object.entries(progress.groups)
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, stat]) => ({ key: k.slice(prefix.length), label: label(k.slice(prefix.length)), stat }))
      .sort((a, b) => (order ? order.indexOf(a.key) - order.indexOf(b.key) : a.key.localeCompare(b.key)))
  const streets = named('street:', (k) => (k === 'pre' ? 'Preflop' : (STREETS[Number(k)] ?? k)))
  const facing = named('facing:', (k) => (k === 'bet' ? 'Facing a bet or raise' : 'First to act or checked to'))
  const types = named('type:', (k) => k, MADE_TYPES)
  const spots = rows.map((r) => ({ key: r.spot.id, label: r.spot.name, stat: r.stat }))
  // The places losing the most, among those with enough hands to mean something.
  const average = total.loss / total.n
  const weak = [...streets.map((r) => ({ ...r, kind: 'Street' })), ...facing.map((r) => ({ ...r, kind: 'Situation' })), ...types.map((r) => ({ ...r, kind: 'Hand type' })), ...spots.map((r) => ({ ...r, kind: 'Spot' }))]
    .filter((r) => r.stat.n >= 8 && r.stat.lossPct / r.stat.n > average * 1.25 && r.stat.lossPct / r.stat.n >= 0.3)
    .sort((a, b) => b.stat.lossPct / b.stat.n - a.stat.lossPct / a.stat.n)
    .slice(0, 5)
  return (
    <div className="space-y-2">
      <Panel title="Drills so far" actions={<ConfirmButton label="Clear progress" confirmLabel="Clear all progress" onConfirm={() => updateProgress((p) => ({ ...p, stats: {}, groups: {}, mistakes: [], review: [], asked: 0 }))} />} footer="Kept in this browser only">
        <KpiRow
          items={[
            { label: 'Hands', value: total.n },
            { label: 'Mistakes', value: total.bad },
            { label: 'Lost per hand', value: num(average), unit: '% of pot' },
          ]}
        />
      </Panel>
      <Panel title="Where you lose the most" note={<>against <Num>{num(average)}%</Num> of pot per hand overall</>} footer={progress.review.length > 0 ? `${progress.review.length} missed ${progress.review.length === 1 ? "hand is" : "hands are"} waiting to come back in the Trainer` : undefined}>
        {weak.length ? (
          <Table caption="The places you lose the most">
            <thead>
              <tr>
                <Th>Where</Th>
                <Th num>Hands</Th>
                <Th num>Lost, % of pot</Th>
                <Th num>Above average</Th>
              </tr>
            </thead>
            <tbody>
              {weak.map((w) => (
                <tr key={w.kind + w.key}>
                  <Td>
                    <span className="font-medium">{w.label}</span>
                    <span className="ml-2 text-muted-foreground">{w.kind}</span>
                  </Td>
                  <Td num>{w.stat.n}</Td>
                  <Td num>{perHand(w.stat)}</Td>
                  <Td num>{signed(w.stat.lossPct / w.stat.n - average, 2)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="text-muted-foreground">
            {total.n < 40 ? 'Nothing stands out yet. This fills in after a few dozen hands.' : 'Nothing stands out: your losses are spread evenly.'}
          </p>
        )}
      </Panel>
      <div className="grid gap-2 @roomy:grid-cols-3">
        <Breakdown title="By street" rows={streets} />
        <Breakdown title="By situation" rows={facing} />
        <Breakdown title="By hand type" rows={types} />
      </div>
      <Breakdown title="By spot" rows={[...spots].sort((a, b) => b.stat.lossPct / b.stat.n - a.stat.lossPct / a.stat.n)} />
      {progress.mistakes.length > 0 && (
        <Panel title="Recent mistakes" note={`latest ${Math.min(50, progress.mistakes.length)}`}>
          <ul>
            {progress.mistakes.slice(0, 50).map((m, i) => (
              <li key={m.at} className={i ? 'flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border py-2' : 'flex flex-wrap items-center gap-x-3 gap-y-1 pb-2'}>
                <Cards text={m.hand} size="s" />
                <Cards text={m.board} size="s" />
                <span className="min-w-0 flex-1 basis-sentence">
                  You chose {m.chose.toLowerCase()}; best was {m.best.toLowerCase()}, <Num>{m.lossPct}%</Num> of the pot.
                  <span className="block text-muted-foreground">{m.spot}. {m.line}.</span>
                </span>
                <Link to="/" search={{ spot: m.spotId, board: m.board.slice(0, 6), path: m.path || undefined, hand: handClass(m.hand) }} className="link inline-flex h-row items-center">
                  Open in Study
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}

function Breakdown({ title, rows }: { title: string; rows: { key: string; label: string; stat: Tally }[] }) {
  return (
    <Panel title={title}>
      {rows.length ? (
        <Table caption={title}>
          <thead>
            <tr>
              <Th><span className="sr-only">{title}</span></Th>
              <Th num>Hands</Th>
              <Th num>Mistakes</Th>
              <Th num>Lost, % of pot</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <Td>{r.label}</Td>
                <Td num>{r.stat.n}</Td>
                <Td num>{r.stat.bad}</Td>
                <Td num>{perHand(r.stat)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="text-muted-foreground">Counted from your next drill on.</p>
      )}
    </Panel>
  )
}
