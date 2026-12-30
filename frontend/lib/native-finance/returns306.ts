import { formatDriverMoney as rub, roundDriverDivision } from './money'
import type { Context, Insight } from './types250'

function share(units: number, sold: number): string {
  const n = roundDriverDivision(BigInt(units) * 10000n, BigInt(sold))
  return String(n / 100n) + ',' + String(n % 100n).padStart(2, '0') + '%'
}

function windowOf(period: string) {
  const dates = period?.split('/')
  if (dates?.length !== 2 || !dates.every(d => /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d)) return null
  const [start, end] = dates.map(Date.parse)
  return start <= end ? { start, end } : null
}

export function returns306(ctx: Context): Insight[] {
  const lines: Insight[] = []
  let first: Insight | undefined
  for (const { shop, row } of ctx.entries) {
    const { sku, unit, pair, direct } = row.item
    const scope = { group: 'Разбор', store: shop.id, sku }
    const add = (item: Insight) => lines.push({ ...item, ...scope })
    const [a, b] = pair
    const [before, after] = shop.periods
    if (direct || !a || !b || ![a.refunds, b.refunds].every(Number.isSafeInteger)) {
      add({ title: 'Динамика суммы возвратов', status: 'hold', amount: null,
        detail: 'Начисления без сверки возвратов не подтверждают нулевую сумму.',
        action: 'Добавьте детализацию возвратов со ссылками на исходные продажи за оба периода.' })
      continue
    }

    const old = BigInt(Math.abs(a.refunds)), now = BigInt(Math.abs(b.refunds))
    const delta = now - old
    const left = windowOf(before), right = windowOf(after)
    const comparable = shop.periods.length === 2 && left && right && left.end < right.start &&
      left.end - left.start === right.end - right.start
    add({ title: 'Динамика суммы возвратов', status: 'fact', amount: delta,
      detail: before + ': ' + rub(old) + '; ' + after + ': ' + rub(now) +
        '. Изменение ' + rub(delta, true) + '. Это стоимость возвращённого товара, не убыток.',
      action: 'Сверьте цены исходных продаж и количество возвращённых единиц.' })

    // owner_profit indexes the sale period, not the age of a return relative to its booking.
    const valid = [a.qty, b.qty, a.previous, a.current, b.previous, b.current]
      .every(n => Number.isSafeInteger(n) && n >= 0) && a.current === 0 &&
      a.previous <= a.qty && b.previous <= a.qty - a.previous && b.current <= b.qty
    if (!valid) {
      add({ title: 'Привязка возвратов к продажам', status: 'hold', amount: null,
        detail: 'Количество возвратов не согласовано с исходными продажами. Доли не рассчитаны.',
        action: 'Проверьте ссылки на продажи, периоды и повторные строки возвратов.' })
      continue
    }
    add({ title: 'Возвраты по прошлым продажам', status: 'fact', amount: null,
      detail: after + ': ' + b.previous + ' ' + unit + ' из продаж за ' + before +
        '. Это единицы товара, не число заказов.',
      action: 'Сверьте дату исходной продажи и дату возврата. Не относите эти единицы к новым продажам.' })
    add({ title: 'Возвраты по текущим продажам', status: 'fact', amount: null,
      detail: after + ': возвращено ' + b.current + ' ' + unit + ' из ' + b.qty +
        ' проданных. Сумма по этой группе отдельно не выделена.',
      action: 'Проверьте причины возвратов по заказам этого периода и даты приёмки.' })

    if (comparable && a.qty && b.qty) {
      add({ title: 'Доля возвратов внутри периода продажи', status: 'fact', amount: null,
        detail: before + ': ' + share(a.previous, a.qty) + ' (' + a.previous + '/' + a.qty +
          '); ' + after + ': ' + share(b.current, b.qty) + ' (' + b.current + '/' + b.qty +
          '). Без поздних возвратов. Это не итоговая доля по всем продажам.',
        action: 'Для итоговой доли дождитесь одинакового срока наблюдения после каждой продажи.' })
    } else {
      add({ title: 'Доли возвратов несопоставимы', status: 'hold', amount: null,
        detail: 'Нужны продажи в обоих периодах одинаковой длительности без пересечения.',
        action: 'Выберите два полных периода и проверьте количество проданных единиц.' })
    }
    if (comparable && delta > 0n && (!first || delta > first.amount!)) {
      first = { ...scope, title: 'В первую очередь сверить SKU ' + sku, status: 'check', amount: delta,
        detail: shop.label + ' · наибольший рост суммы возвратов: ' + rub(delta, true) +
          '. Это повод для сверки, не оценка потерь.',
        action: 'Разделите возвраты по дате продажи и проверьте заказы с наибольшими суммами.' }
    }
  }
  if (first) lines.unshift(first)
  return lines
}
