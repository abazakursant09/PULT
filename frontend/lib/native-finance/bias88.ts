/** Add to the forecast. Training errors only: actual minus baseline, in kopecks. */
export function bias88(errors: bigint[]): bigint {
  if (errors.length < 2) return 0n
  const sorted = [...errors].sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
  const mid = Math.floor(sorted.length / 2)
  const lower = sorted[sorted.length - 1 - mid]
  const upper = sorted[mid]
  // Select the median closest to zero: require a strict sign majority and
  // never average a lone extreme observation into a two-point estimate.
  if (lower > 0n) return lower
  if (upper < 0n) return upper
  return 0n
}
