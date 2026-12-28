import { Link } from '@tanstack/react-router'
import { ConfirmButton } from '@/components/ui/button'
import { KpiRow } from '@/components/ui/kpi'
import { Panel } from '@/components/ui/panel'
import { Cards } from '@/components/ui/playing-card'
import { EmptyState } from '@/components/ui/states'
import { Table, Td, Th } from '@/components/ui/table'
import { GapFigure } from '@/features/study/StudyPage'
import { num } from '@/lib/format'
import { meanGap, removeComparison, useComparisons } from '@/lib/compare'

export function ComparePage() {
  const list = useComparisons()
  const gaps = list.map(meanGap)
  const mean = gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1)
  return (
    <div className="space-y-2">
      <Panel title="Checking our solutions against another solver">
        <ol className="max-w-grid list-decimal space-y-1 pl-5">
          <li>Open the same spot in the other solver: same game type, stack depth, positions and flop.</li>
          <li>Here, open that flop in Study and go to the same decision.</li>
          <li>Choose “Compare this decision with another solver” and type in their whole-range percentages, with all bet sizes added together.</li>
        </ol>
        <p className="mt-3 max-w-grid text-muted-foreground">
          Read the numbers off by eye and type them in. Do not script or scrape another product: most forbid it in their terms. Expect small gaps even when both are right, because the two use different preflop ranges, bet sizes and rake. Within about 5 points is agreement; a gap over 10 points on a simple decision is worth a look.
        </p>
      </Panel>
      {list.length === 0 ? (
        <EmptyState title="No readings yet.">
          Open a decision in <Link to="/" className="link">Study</Link> and compare it there.
        </EmptyState>
      ) : (
        <>
          <Panel title="Readings so far" footer="Kept in this browser only">
            <KpiRow
              items={[
                { label: 'Decisions', value: list.length },
                { label: 'Average gap', value: num(mean, 1), unit: 'points' },
                { label: 'Over 10 points', value: gaps.filter((g) => g > 10).length },
              ]}
            />
          </Panel>
          {list.map((c) => (
            <Panel
              key={c.key}
              title={c.spot}
              actions={
                <>
                  <Link to="/" search={{ spot: c.spotId, board: c.board, path: c.path || undefined }} className="link mr-2 inline-flex h-row items-center">
                    Open in Study
                  </Link>
                  <ConfirmButton label="Remove" confirmLabel="Remove this reading" onConfirm={() => removeComparison(c.key)} />
                </>
              }
              footer={c.source ? `Theirs: ${c.source}` : undefined}
            >
              <div className="mb-2 flex flex-wrap items-center gap-3">
                <Cards text={c.board} size="s" />
                <span className="text-muted-foreground">{c.line}</span>
              </div>
              <Table caption={`${c.spot}, ${c.line}`}>
                <thead>
                  <tr>
                    <Th>Action</Th>
                    <Th num>Ours, %</Th>
                    <Th num>Theirs, %</Th>
                    <Th num>Gap, points</Th>
                  </tr>
                </thead>
                <tbody>
                  {c.rows.map((r) => (
                    <tr key={r.label}>
                      <Td>{r.label}</Td>
                      <Td num>{num(r.ours * 100, 1)}</Td>
                      <Td num>{num(r.theirs * 100, 1)}</Td>
                      <Td num><GapFigure gap={(r.ours - r.theirs) * 100} /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Panel>
          ))}
        </>
      )}
    </div>
  )
}
