import { cn } from '@/lib/cn'
import { SUIT_SYMBOL, cardsOf } from '@/lib/poker'

type Size = 's' | 'm' | 'l'

const SUIT_NAME: Record<string, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' }

/** One card, in a four-colour deck: rank over suit. */
export function PlayingCard({ card, size = 'm' }: { card: string; size?: Size }) {
  const rank = card[0] === 'T' ? '10' : card[0]
  const suit = card[1]
  return (
    <span
      role="img"
      aria-label={`${rank} of ${SUIT_NAME[suit]}`}
      className={cn(
        'inline-flex shrink-0 flex-col items-center justify-center rounded-panel border border-border bg-panel font-mono leading-none font-semibold',
        size === 's' && 'h-card-s-tall w-card-s text-label',
        size === 'm' && 'h-card-m-tall w-card-m gap-px text-base',
        size === 'l' && 'h-card-l-tall w-card-l gap-1 text-kpi',
        suit === 's' && 'text-suit-s',
        suit === 'h' && 'text-suit-h',
        suit === 'd' && 'text-suit-d',
        suit === 'c' && 'text-suit-c',
      )}
    >
      <span aria-hidden>{rank}</span>
      <span aria-hidden className={size === 'l' ? 'text-value' : 'text-label'}>
        {SUIT_SYMBOL[suit]}
      </span>
    </span>
  )
}

/** A run of cards written together, such as a board ("Ks7d2c") or a hand. */
export function Cards({ text, size }: { text: string; size?: Size }) {
  return (
    <span className="inline-flex gap-1 align-middle">
      {cardsOf(text).map((c) => (
        <PlayingCard key={c} card={c} size={size} />
      ))}
    </span>
  )
}
