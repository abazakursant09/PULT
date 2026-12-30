const abs = (value:bigint) => value < 0n ? -value : value

// Chronological holdout only. The correction was fixed before these periods.
export function gate88(errors:bigint[], correction:bigint):boolean {
  if (errors.length < 2 || typeof correction !== 'bigint' || correction === 0n) return false
  let original = 0n, adjusted = 0n, worst = 0n, adjustedWorst = 0n
  let wins = 0
  for (let i = 0; i < errors.length; i++) {
    const error = errors[i]
    if (typeof error !== 'bigint') return false
    const before = abs(error)
    const after = abs(error - correction)
    // Reject a recent reversal even if older gains hide it in the mean.
    if (i >= errors.length - 2 && after > before) return false
    if (after < before) wins++
    original += before
    adjusted += after
    if (before > worst) worst = before
    if (after > adjustedWorst) adjustedWorst = after
  }
  // Equal sample sizes: compare MAE numerators without rounding.
  return adjusted < original && adjustedWorst <= worst && wins * 2 > errors.length
}
