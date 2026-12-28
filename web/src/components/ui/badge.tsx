import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type Tone = 'good' | 'ok' | 'bad' | 'off'

/** A tone's mark: a circle for good, a diamond for watch this, a square for wrong. */
export function ToneMark({ tone }: { tone: Tone }) {
  if (tone === 'off') return null
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block shrink-0',
        tone === 'good' && 'size-dot rounded-full bg-tone-good',
        tone === 'ok' && 'size-diamond rotate-45 bg-tone-ok',
        tone === 'bad' && 'size-dot bg-tone-bad',
      )}
    />
  )
}

/** A label for a value from a small fixed set. Its tone adds a mark, and a tint when it wants an eye. */
export function Badge({ tone = 'off', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-badge items-center gap-2 rounded-panel border px-2 font-medium whitespace-nowrap text-foreground',
        tone === 'ok' && 'border-tone-ok bg-tone-ok-fill',
        tone === 'bad' && 'border-tone-bad bg-tone-bad-fill',
        (tone === 'good' || tone === 'off') && 'border-border bg-panel-raised',
      )}
    >
      <ToneMark tone={tone} />
      {children}
    </span>
  )
}
