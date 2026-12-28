import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { KpiRow } from '@/components/ui/kpi'
import { Num } from '@/components/ui/num'
import { Panel } from '@/components/ui/panel'
import { Cards } from '@/components/ui/playing-card'
import { Alert, EmptyState } from '@/components/ui/states'
import { Table, Td, Th } from '@/components/ui/table'
import { handsQuery, uploadHands } from '@/lib/api'
import { num } from '@/lib/format'
import { GRADE_TEXT, handClass, pct } from '@/lib/poker'
import type { ReviewedHand } from '@/lib/types'

export function HandsPage() {
  const { data } = useSuspenseQuery(handsQuery)
  const client = useQueryClient()
  const [status, setStatus] = useState('')
  const picker = useRef<HTMLInputElement>(null)

  const [failures, setFailures] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  async function upload(files: FileList | null) {
    if (!files?.length || busy) return
    setBusy(true)
    const done: string[] = []
    const bad: string[] = []
    for (const file of files) {
      try {
        const res = await uploadHands(file)
        done.push(`${file.name}: ${res.hands} hands`)
      } catch (e) {
        bad.push(`${file.name}: ${(e as Error).message}`)
      }
    }
    setStatus(done.join('. '))
    setFailures(bad)
    setBusy(false)
    await client.invalidateQueries({ queryKey: handsQuery.queryKey })
  }

  return (
    <div className="space-y-2">
      <Panel title="Import GGPoker hand histories">
        <p className="max-w-grid text-muted-foreground">
          Text files downloaded from PokerCraft. Hands that reach a flop in a spot the library covers are reviewed on every street. Their boards are solved first.
        </p>
        <input ref={picker} type="file" accept=".txt" multiple hidden onChange={(e) => void upload(e.target.files)} />
        <Button variant="primary" className="mt-3" aria-disabled={busy} onClick={() => !busy && picker.current?.click()}>
          <Icon name="upload" />
          {busy ? 'Importing…' : 'Choose files'}
        </Button>
        <div className="mt-3 space-y-2" aria-live="polite">
          {status && <Alert>{status}</Alert>}
          {failures.map((f) => (
            <Alert key={f} tone="danger">{f}</Alert>
          ))}
        </div>
      </Panel>

      {data.total === 0 ? (
        <EmptyState title="No hands imported yet.">Choose one or more hand history files above.</EmptyState>
      ) : (
        <>
          <Panel title="Imported" footer={data.reasons.length > 0 ? `Not covered: ${data.reasons.map(([why, n]) => `${n} ${why}`).join(', ')}` : undefined}>
            <KpiRow
              items={[
                { label: 'Hands', value: data.total },
                { label: 'In a library spot', value: data.matched },
                { label: 'Reviewed', value: data.reviewed },
                { label: 'Waiting to be solved', value: data.matched - data.reviewed },
              ]}
            />
          </Panel>
          {data.leaks.length > 0 && (
            <Panel title="Where you lose the most">
              <Table caption="Losses by spot in your own hands">
                <thead>
                  <tr>
                    <Th>Spot</Th>
                    <Th num>Decisions</Th>
                    <Th num>Mistakes</Th>
                    <Th num>Lost, % of pot</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.leaks.map((k) => (
                    <tr key={k.spot}>
                      <Td>{k.spot}</Td>
                      <Td num>{k.n}</Td>
                      <Td num>{k.bad}</Td>
                      <Td num>{num(k.loss_pct / Math.max(1, k.n))}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Panel>
          )}
          <div className="grid gap-2 @roomy:grid-cols-2">
            {data.hands.map((h) => (
              <HandCard key={h.id} h={h} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** A street's name as the start of a sentence. */
const street = (name?: string) => {
  const s = name ?? 'flop'
  return s[0].toUpperCase() + s.slice(1)
}

function HandCard({ h }: { h: ReviewedHand }) {
  return (
    <Panel
      title={h.spot}
      actions={<Link to="/" search={{ spot: h.spot_id, board: h.board, hand: handClass(h.cards) }} className="link inline-flex h-row items-center">Open in Study</Link>}
      footer={`${h.date.slice(0, 10)}, ${h.pos}, ${h.effective_bb} bb effective`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <Cards text={h.cards} />
        <Cards text={h.board + (h.turn ?? '') + (h.river ?? '')} />
      </div>
      <ul className="mt-3 space-y-2">
        {h.preflop_weight < 0.05 && <li><Badge tone="bad">{GRADE_TEXT.bad}</Badge> <span className="ml-1">Preflop: the solver does not reach this flop with this hand.</span></li>}
        {h.status === 'queued' && <li className="text-muted-foreground">Flop queued for solving.</li>}
        {h.status === 'reviewed' && h.decisions.length === 0 && <li className="text-muted-foreground">No decision of yours to review.</li>}
        {h.decisions.map((d, i) => (
          <li key={i}>
            {d.out_of_range || !d.grade ? (
              <span className="text-muted-foreground">
                {street(d.street)}, {d.line}: you chose {d.chose.toLowerCase()}; the hand is not in the solved range here.
              </span>
            ) : (
              <>
                <Badge tone={d.grade}>{GRADE_TEXT[d.grade]}</Badge>
                <span className="ml-2">
                  {street(d.street)}, {d.line}: you chose {d.chose.toLowerCase()}, which the solver plays <Num>{pct(d.freq)}</Num>
                  {(d.loss_bb ?? 0) >= 0.005 && <>; best was {d.best?.toLowerCase()}, costing <Num>{num(d.loss_bb)} bb</Num></>}.
                </span>
              </>
            )}
          </li>
        ))}
        {h.later_queued && <li className="text-muted-foreground">Turn and river queued for solving.</li>}
      </ul>
    </Panel>
  )
}
