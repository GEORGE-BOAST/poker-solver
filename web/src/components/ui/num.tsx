import type { ReactNode } from 'react'

/** A figure inside a sentence or a note: mono, with tabular figures, like every other number. */
export function Num({ children }: { children: ReactNode }) {
  return <span className="tabular font-mono">{children}</span>
}
