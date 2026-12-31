export function advice(
  net: number | null, already: number, safe: number, stressGap: number, plan: number, gain: number,
): { take: number | null; retain: number | null; action: string } {
  if ((net !== null && !Number.isSafeInteger(net)) || !Number.isSafeInteger(gain)) {
    throw new Error('Укажите прибыль и прогнозный результат в целых копейках.')
  }
  if ([already, safe, stressGap, plan].some(n => !Number.isSafeInteger(n) || n < 0)) {
    throw new Error('Выводы, доступная сумма, дефицит и план должны быть неотрицательными целыми суммами в копейках.')
  }

  const remaining = net === null ? null : Math.max(0, Math.max(0, net) - already)
  if (stressGap > 0) {
    return {
      take: 0, retain: remaining,
      action: plan > 0
        ? 'Не выводите деньги. Без поступлений возникнет дефицит резерва. Пересмотрите сумму и сроки плана.'
        : 'Не выводите деньги. Сначала покройте дефицит резерва на случай задержки поступлений.',
    }
  }
  if (remaining === null) {
    return { take: null, retain: null, action: 'Сначала подтвердите чистую прибыль за период. Пока отложите вывод.' }
  }
  // The cash limit already includes the plan. Projected gains are not earned profit.
  const take = Math.min(remaining, safe)
  const retain = remaining - take
  let action: string
  if (!remaining) action = 'Не выводите деньги: за период нет невыведенной прибыли.'
  else if (!take) action = 'Отложите вывод: свободных денег сверх резерва нет.'
  else if (retain) action = 'Ограничьте вывод доступной суммой. Остаток прибыли оставьте в бизнесе.'
  else action = 'Можно вывести оставшуюся прибыль за период в пределах рассчитанного лимита.'

  if (plan > 0) {
    action += gain > 0
      ? ' Результат плана пока прогнозный и не увеличивает лимит вывода.'
      : ' Пересмотрите план: прогноз не показывает прибыли.'
  }
  return { take, retain, action }
}
