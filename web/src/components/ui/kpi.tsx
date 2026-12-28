import type { ReactNode } from 'react'

export interface Kpi {
  label: string
  value: ReactNode
  unit?: string
}

/** The one row of headline figures: at most four, each with its unit. */
export function KpiRow({ items }: { items: Kpi[] }) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-2">
      {items.slice(0, 4).map((k) => (
        <div key={k.label} className="min-w-0">
          <dt className="group-label">{k.label}</dt>
          <dd className="tabular font-mono text-kpi font-semibold">
            {k.value}
            {k.unit && <span className="ml-1 font-sans text-label font-normal text-muted-foreground">{k.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
