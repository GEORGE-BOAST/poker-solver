import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** A plain table: text on the left, every number mono and on the right, its unit in the header. */
export function Table({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <table className="w-full border-collapse">
      <caption className="sr-only">{caption}</caption>
      {children}
    </table>
  )
}

export function Th({ num, children, className }: { num?: boolean; children?: ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn('group-label pb-1 font-normal whitespace-nowrap', num ? 'pl-3 text-right' : 'text-left', className)}>
      {children}
    </th>
  )
}

export function Td({ num, children, className }: { num?: boolean; children?: ReactNode; className?: string }) {
  return (
    <td className={cn('border-t border-border py-1.5', num && 'tabular pl-3 text-right font-mono', className)}>{children}</td>
  )
}
