import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/** A labelled control: the label sits above it. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="group-label mb-1 block">{label}</span>
      {children}
    </label>
  )
}

/** `tall` is the touch height, for a form filled in with a thumb; `figure` is for typing a number. */
export function Input({ className, tall, figure, ...rest }: InputHTMLAttributes<HTMLInputElement> & { tall?: boolean; figure?: boolean }) {
  return <input className={cn('text-field', tall && 'h-touch', figure && 'tabular text-right font-mono', className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('text-field', className)} {...rest}>
      {children}
    </select>
  )
}

export function Checkbox({ label, note, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & { label: string; note?: string }) {
  return (
    <label className="flex min-h-row items-center gap-2">
      <input type="checkbox" className="size-4 accent-accent" {...rest} />
      <span>
        {label}
        {note && <span className="ml-2 text-muted-foreground">{note}</span>}
      </span>
    </label>
  )
}
