// The one place a number is turned into text: a real minus sign, never "-0.00", and a
// missing value is a dash, never zero.

export const MISSING = '–'

/** A figure to a fixed number of decimals. */
export function num(x: number | undefined | null, digits = 2): string {
  if (x === undefined || x === null || !Number.isFinite(x)) return MISSING
  const text = Math.abs(x).toFixed(digits)
  return x < 0 && Number(text) !== 0 ? `−${text}` : text
}

/** A change, always carrying its sign unless it shows as zero. */
export function signed(x: number | undefined | null, digits = 1): string {
  const text = num(x, digits)
  return x && x > 0 && Number(text) !== 0 ? `+${text}` : text
}
