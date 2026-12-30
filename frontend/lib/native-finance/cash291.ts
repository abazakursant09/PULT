import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Insight } from './types250'

function nonnegative(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function cash291({ shops, snapshot: s, goal }: Context): Insight[] {
  // Snapshot is shared: never attribute a portfolio total to each store.
  const scope = shops.length === 1 ? { store: shops[0].id } : {}
  const result: Insight[] = []
  function add(title: string, status: Insight['status'], detail: string, action: string, amount: bigint | null = null) {
    result.push({ group: 'Разбор', ...scope, title, status, detail, action, amount })
  }
  const missing = new Set(s?.missing ?? [])
  const aligned = !!s?.period && shops.length > 0 && shops.every(shop => shop.periods[1] === s.period)
  if (!aligned) missing.add('Сверьте период снимка с текущим периодом всех магазинов.')
  if (!s?.stamp?.trim()) missing.add('Обновите снимок расчёта.')
  if (!Number.isSafeInteger(s?.net)) missing.add('Подтвердите вклад SKU, постоянные расходы и налог.')
  const net = s && !missing.size && s.net !== null ? BigInt(s.net) : null
  if (net === null) {
    add('Чистый результат', 'hold', 'Результат за период не подтверждён.', [...missing].join(' '))
  } else {
    add('Чистый результат', 'fact', s!.period + ': ' + rub(net) + ' по снимку. Это не остаток денег.',
      net < 0n ? 'Сверьте расходы и налог с вкладом товаров.' : 'Перед выводом проверьте календарь платежей.', net)
  }

  if (!nonnegative(s?.safe)) missing.add('Заполните остаток, резерв и календарь платежей.')
  if (!nonnegative(s?.gap)) missing.add('Проверьте нехватку до резерва на 90 дней.')
  if (!nonnegative(s?.withdrawal)) missing.add('Укажите уже выведенную сумму и задержку поступлений.')
  if (aligned && s && nonnegative(s.gap) && s.gap > 0) {
    add('Доля доступного лимита', 'check', 'До резерва за 90 дней не хватает ' + rub(BigInt(s.gap)) + '.',
      'Сверьте даты обязательств и поступлений до вывода денег.')
  } else if (net !== null && s && s.gap === 0 && nonnegative(s.safe) && s.safe > 0 &&
             nonnegative(s.withdrawal) && s.withdrawal <= s.safe && s.withdrawal <= Math.max(0, s.net!)) {
    const limit = BigInt(s.safe), take = BigInt(s.withdrawal)
    const tenths = round(take * 1000n, limit)
    add('Доля доступного лимита', 'fact',
      'Расчётный вывод ' + rub(take) + ' из ' + rub(limit) + ' сверх резерва: ' +
      (tenths / 10n) + ',' + (tenths % 10n) + '%. Это не доля денег на счёте.',
      'Перед выводом обновите остаток и даты платежей.')
  } else {
    add('Доля доступного лимита', 'hold', s?.safe === 0 ? 'Лимит сверх резерва нулевой. Доля не определена.' :
      'Нет согласованных данных для расчёта доли.', 'Сверьте расчётный вывод, лимит и нехватку до резерва.')
  }

  if (typeof goal !== 'bigint' || goal < 0n) {
    missing.add('Укажите неотрицательную цель по чистому результату.')
  } else if (net !== null) {
    const delta = net - goal
    add('Разница до цели', 'fact', 'Результат минус цель ' + rub(goal) + ': ' + rub(delta, true) + '.',
      delta < 0n ? 'Проверьте, где можно закрыть недобор ' + rub(-delta) + '.' :
        'Сверьте дополнительные расходы до фиксации результата.', delta)
  }
  if (missing.size) add('Недостающие реквизиты', 'hold', [...missing].join(' '),
    'Заполните недостающие поля и пересчитайте снимок.')
  if (net !== null) {
    const cushion = net > 0n ? net : 0n
    add('Чувствительность к дополнительным расходам', 'model',
      'При неизменных доходах и налоге каждый дополнительный 1 ₽ уменьшит результат на 1 ₽. ' +
      (net > 0n ? 'До нуля: ' + rub(cushion) + '.' : 'Запаса до убытка нет.'),
      'Вычтите новый расход из результата периода. Платёж отдельно проверьте в календаре.', cushion)
  }
  return result
}
