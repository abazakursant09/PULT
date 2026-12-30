// Sales alone show a pattern, not its cause. Compare corresponding months
// as shares of each year's sales so a change in scale is not a seasonal peak.
function recurring(qty: number[]): boolean {
  if (qty.length < 24) return false
  const years = [qty.slice(-24, -12), qty.slice(-12)]
  const shares = years.map(year => {
    const total = year.reduce((sum, n) => sum + n, 0)
    return year.map(n => total ? 12 * n / total : 0)
  })
  const [a, b] = shares
  if (!a.some((n, i) => n >= 1.25 && b[i] >= 1.25) ||
      !a.some((n, i) => n <= 0.8 && b[i] <= 0.8)) return false
  // A steady rise or decline spanning the year boundary is not a cycle.
  const changes = qty.slice(-24).map((n, i, all) => i ? n - all[i - 1] : 0)
  if (!changes.some(n => n > 0) || !changes.some(n => n < 0)) return false
  return a.every((n, i) => Math.abs(n - b[i]) <= 0.2)
}

export function profile88(qty: number[]): string {
  if (qty.some(n => !Number.isSafeInteger(n) || n < 0))
    return 'Проверьте продажи: нужны целые неотрицательные значения за каждый месяц.'
  if (qty.length < 3) return 'Короткая история: для оценки нужны хотя бы 3 месяца продаж.'
  if (recurring(qty)) return 'Признаки сезонности: пики и спады продаж повторились в двух годовых циклах.'

  const recent = qty.slice(-12)
  const low = Math.min(...recent), high = Math.max(...recent)
  const span = ' за последние ' + recent.length + ' мес.'
  if (!high) return 'Продаж нет' + span + ' Оценить спрос нельзя.'
  if (BigInt(high) * 10n <= BigInt(low) * 11n)
    return 'Стабильные продажи' + span + ' Разброс не более 10% от минимума.'
  const first = recent[0], last = recent[recent.length - 1]
  const move = first + ' → ' + last + ' шт.'
  if (recent.every((n, i) => !i || n >= recent[i - 1]))
    return 'Рост продаж' + span + ' ' + move
  if (recent.every((n, i) => !i || n <= recent[i - 1]))
    return 'Снижение продаж' + span + ' ' + move
  return 'Нестабильные продажи' + span + ' От ' + low + ' до ' + high + ' шт. в месяц.'
}
