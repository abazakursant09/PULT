import { formatDriverMoney as rub } from './money'
import { guard60 } from './guard60'
import type { Context, Entry, Insight } from './types250'

type Decision = Pick<Insight, 'status' | 'title' | 'detail' | 'action' | 'amount'>

function hold(detail: string): Decision {
  return { status: 'hold', title: 'Лимит рекламы не рассчитан', detail, amount: null,
    action: 'Сверьте полную выручку, комиссию, рекламу и себестоимость по SKU за один период.' }
}

function calculate({ row, shop }: Entry): Decision {
  const { item, cost, after } = row
  if (item.net !== false || item.direct) {
    return hold('Нетто-сумма или отдельные начисления не подтверждают полный состав затрат.')
  }
  const p = item.pair?.[1]
  if (!row.ready || typeof cost !== 'bigint' || cost < 0n || typeof after !== 'bigint' ||
      !shop.periods[1] || !p || ![p.sales, p.qty, p.fee, p.delivery, p.ads, p.other]
        .every(n => Number.isSafeInteger(n) && n >= 0) || !p.sales || !p.qty ||
      p.refunds !== 0 || p.previous !== 0 || p.current !== 0) {
    return hold('Не хватает сверенных продаж и затрат либо есть возвраты. Неизвестные суммы не заменены нулём.')
  }
  const spend = BigInt(p.ads)
  const beforeAds = BigInt(p.sales) - BigInt(p.fee) - BigInt(p.delivery) -
    BigInt(p.other) - cost * BigInt(p.qty)
  if (beforeAds - spend !== after) return hold('Расходы с учётом рекламы не сходятся с вкладом товара.')
  const detail = shop.periods[1] + ': реклама ' + rub(spend) + ', вклад после неё ' + rub(after) + '. '
  if (beforeAds <= 0n) {
    return { status: 'hold', title: 'Одного отключения рекламы недостаточно', amount: null,
      detail: detail + 'При нулевом расходе и тех же продажах вклад составит ' + rub(beforeAds) + '.',
      action: 'До нового рекламного теста проверьте закупочную цену, доставку и комиссию.' }
  }

  // The current contribution already includes ad spend. Keep one kopeck above break-even.
  const cap = beforeAds - 1n
  const room = cap - spend
  const action = room < 0n ? 'Проверьте сокращение на ' + rub(-room) + '.'
    : room === 0n ? 'Не увеличивайте расход: запаса нет.'
      : 'Запас до лимита — ' + rub(room) + '. Перед увеличением проверьте прирост на контрольной группе.'
  return { status: 'model', title: 'Лимит рекламы для положительного вклада', amount: cap,
    detail: detail + 'Общий лимит ' + rub(cap) + ' оставляет 0,01 ₽ при тех же продажах и остальных затратах.',
    action: action + ' Расчёт не связывает выкупы с рекламой.' }
}

export function ads476(ctx: Context): Insight[] {
  const valid = guard60(ctx)
  const groups = new Map<string, Entry[]>()
  for (const entry of ctx.entries) {
    const key = JSON.stringify([entry.shop.id, entry.row.item.sku.trim()])
    const group = groups.get(key) ?? []
    group.push(entry)
    groups.set(key, group)
  }
  const result: Insight[] = []
  for (const group of groups.values()) {
    const entry = group[0]
    const { shop, row } = entry
    const sku = row.item.sku
    const decision = valid(entry, 'ads') ? calculate(entry)
      : hold('Не подтверждены магазин, уникальность SKU или состав вклада без возвратов.')
    result.push({ ...decision, store: shop.id, sku, group: 'Реклама' })
  }
  return result
}
