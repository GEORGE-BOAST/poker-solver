import { useMemo } from 'react'
import { num } from '@/lib/format'
import { byClass, pct, rangeSummary } from '@/lib/poker'
import type { TreeNode } from '@/lib/types'
import { ActionLegend } from './strategy-bar'

/** The legend above the grid, which is also its readout: the whole range, or the hand pointed at. */
export function Readout({ node, cls, type, equity = true }: { node: TreeNode; cls?: string; type?: string; equity?: boolean }) {
  const cell = useMemo(() => (cls ? byClass(node).get(cls) : undefined), [node, cls])
  const sum = useMemo(() => rangeSummary(node), [node])
  return (
    <div className="mb-2 flex min-h-row flex-wrap items-center gap-x-4 gap-y-1" >
      <span className="font-semibold">{cell ? <span className="font-mono">{cell.cls}</span> : (type ?? 'Whole range')}</span>
      <ActionLegend actions={node.actions} freq={cell ? cell.strategy : sum.freq} />
      <span className="tabular font-mono text-muted-foreground">
        EV {num(cell ? cell.ev : sum.ev)} bb{equity && `, equity ${pct(cell ? cell.eq : sum.eq)}`}
      </span>
    </div>
  )
}
