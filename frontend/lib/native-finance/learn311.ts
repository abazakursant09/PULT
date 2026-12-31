import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Insight, Outcome } from './types250'

const names = { price: 'Цена', ads: 'Реклама', freight: 'Доставка' }
const abs = (n: bigint) => n < 0n ? -n : n
const minimum = 3

type History = {
  store: string
  sku: string
  kind: Outcome['kind']
  periods: Map<string, Outcome>
  conflict: boolean
}

export function learn311(ctx: Context): Insight[] {
  const result: Insight[] = []
  const histories = new Map<string, History>()
  for (const { shop, row, outcomes } of ctx.entries) {
    const store = shop.id, { sku, unit } = row.item
    if (!outcomes.length) {
      result.push({ group: 'Разбор', store, sku, status: 'hold', amount: null,
        title: 'Нет проверенных прогнозов', detail: 'По этому SKU нет сопоставимых результатов решений.',
        action: 'Сохраните прогноз до изменения и сверяйте вклад за следующий полный период.' })
    }
    for (const o of outcomes) {
      const key = JSON.stringify([shop.market, store, sku, unit, o.kind])
      const h = histories.get(key) ?? { store, sku, kind: o.kind, periods: new Map<string, Outcome>(), conflict: false }
      const previous = h.periods.get(o.period)
      if (!o.period.trim() || (previous && (previous.actual !== o.actual || previous.expected !== o.expected))) {
        h.conflict = true
      }
      h.periods.set(o.period, o)
      histories.set(key, h)
    }
  }

  for (const { store, sku, kind, periods, conflict } of histories.values()) {
    const emit = (status: Insight['status'], title: string, detail: string, action: string,
      amount: bigint | null = null) => {
      result.push({ group: 'Разбор', store, sku, status, title: names[kind] + ' · ' + title,
        detail, action, amount })
    }
    if (conflict) {
      emit('hold', 'Конфликт истории', 'За один период нет однозначной пары прогноз–факт.',
        'Сверьте сохранённое решение и изменение вклада за этот период.')
      continue
    }
    const history = [...periods.values()].sort((a, b) => a.period.localeCompare(b.period))
    const n = history.length
    const last = history[n - 1]
    let bias = 0n, absolute = 0n, original = 0n, corrected = 0n
    let negatives = 0, lossesInRow = 0, overInRow = 0
    let worst: Outcome | undefined
    for (const [i, o] of history.entries()) {
      const error = o.expected - o.actual
      // Backtest the correction before including this period in the running mean.
      if (i >= 2) {
        const adjusted = o.expected - round(bias, BigInt(i))
        original += abs(error)
        corrected += abs(adjusted - o.actual)
      }
      bias += error
      absolute += abs(error)
      overInRow = error > 0n ? overInRow + 1 : 0
      if (o.actual < 0n) {
        negatives++
        lossesInRow++
        if (!worst || o.actual < worst.actual) worst = o
      } else lossesInRow = 0
    }

    const mae = round(absolute, BigInt(n))
    emit('fact', 'Ошибка прогноза',
      `Сверено: ${n}. Средняя абсолютная ошибка ${rub(mae)}. ${last.period}: прогноз ${rub(last.expected, true)}, изменение вклада ${rub(last.actual, true)}.`,
      'Сравните условия продаж. Изменение вклада не доказывает эффект действия.', mae)

    if (n >= minimum) {
      const mean = round(bias, BigInt(n))
      const high = overInRow >= minimum
      emit(high ? 'check' : 'fact', high ? 'Систематическое завышение' : 'Смещение прогноза',
        `Прогноз минус факт в среднем: ${rub(mean, true)}. Завышений подряд в конце ряда: ${overInRow}.`,
        high ? 'Пересмотрите допущения: три последних прогноза или больше были выше факта.'
          : 'Не путайте завышение с убытком: фактический вклад мог вырасти.', mean)

      const tests = BigInt(n - 2)
      emit('model', 'Последовательная проверка',
        `Проверок: ${tests}. С третьего прогноза вычитаем среднюю ошибку только прошлых периодов. Средняя абсолютная ошибка: ${rub(round(original, tests))} → ${rub(round(corrected, tests))}.`,
        corrected < original ? 'Поправка снизила ошибку в истории. Проверьте её на следующем периоде.'
          : 'Поправка не снизила ошибку. Не применяйте её автоматически.')
    }
    emit(worst ? 'check' : 'fact', 'Отрицательные результаты',
      `Снижение вклада: ${negatives} из ${n}.` + (worst ? ` Худшее изменение: ${rub(worst.actual)} за ${worst.period}.` : ''),
      'Сверьте выкупы, цену и расходы. Снижение вклада не означает отрицательную прибыль.', worst?.actual ?? null)

    if (n < minimum) {
      emit('hold', 'Недостаточно данных для решения',
        `Проверок: ${n} из ${minimum}. Рано судить о смещении и проверять поправку на следующем наблюдении.`,
        'Соберите сопоставимые результаты этого действия. Не повторяйте его только ради статистики.')
    } else if (lossesInRow >= minimum) {
      emit('check', 'Приостановить повторение',
        `Последние ${lossesInRow} проверок подряд показали снижение вклада. Причина не установлена.`,
        'Прекратите повторять действие до сверки спроса, наличия и затрат с контролем.')
    } else {
      emit('check', 'Условия повторения',
        `Нет трёх снижений подряд в конце ряда. Последний результат: ${rub(last.actual, true)}.`,
        'Не масштабируйте по истории. Перед новым тестом задайте контроль и предел потерь.')
    }
  }
  return result
}
