export function profit(
  contribution: number | null,
  fixed: number | null,
  tax: number | null,
  complete: boolean,
): { net: number | null; missing: string[] } {
  if (typeof complete !== 'boolean') throw new Error('Укажите, полны ли данные за период.')
  if (contribution !== null && !Number.isSafeInteger(contribution)) {
    throw new Error('Укажите вклад товаров в целых копейках.')
  }
  if (fixed !== null && (!Number.isSafeInteger(fixed) || fixed < 0)) {
    throw new Error('Постоянные расходы должны быть неотрицательным целым числом копеек.')
  }
  if (tax !== null && (!Number.isSafeInteger(tax) || tax < 0)) {
    throw new Error('Налог должен быть неотрицательным целым числом копеек.')
  }

  const missing: string[] = []
  if (!complete) missing.push('Не подтверждена полнота данных за период.')
  if (contribution === null) missing.push('Неизвестен вклад товаров после вычета затрат по SKU.')
  if (fixed === null) missing.push('Неизвестны постоянные расходы за период.')
  if (tax === null) missing.push('Неизвестен начисленный налог за период.')
  if (!complete || contribution === null || fixed === null || tax === null) {
    return { net: null, missing }
  }

  const net = contribution - fixed - tax
  if (!Number.isSafeInteger(net)) throw new Error('Результат выходит за пределы точного расчёта в копейках.')
  return { net, missing }
}
