/** Joins class names, leaving out the ones that are switched off. */
export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ')
}
