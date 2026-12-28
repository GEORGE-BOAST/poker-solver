import {
  ArrowLeft, Check, ChevronDown, ChevronRight, CircleAlert, LogOut, Moon, RotateCcw, Sun, Upload, User, X,
} from 'lucide-react'

const ICONS = {
  back: ArrowLeft,
  check: Check,
  down: ChevronDown,
  right: ChevronRight,
  alert: CircleAlert,
  signOut: LogOut,
  moon: Moon,
  retry: RotateCcw,
  sun: Sun,
  upload: Upload,
  user: User,
  close: X,
} as const

export type IconName = keyof typeof ICONS

/** The one place an icon comes from: 16px, 1.5 stroke, the colour of the text around it. */
export function Icon({ name }: { name: IconName }) {
  const Glyph = ICONS[name]
  return <Glyph size={16} strokeWidth={1.5} aria-hidden className="shrink-0" />
}
