import { freight } from './freight239'
import { budget } from './budget239'
import { price } from './price239'
import { guard } from './guard240'
import { choose } from './choose240'
import { formatDriverMoney as rub } from './money'
import type { Choice } from './types239'
import type { Scenario } from './types240'
import type { Context, Insight } from './types250'

const names = { freight: 'доставка', ads: 'реклама', price: 'цена' }
const conditions = {
  freight: 'Подтвердите тариф и маршрут без ухудшения сроков.',
  ads: 'Проверьте сокращение бюджета на контрольной группе.',
  price: 'Проверьте цену на малой партии при той же доле комиссии.',
}

function target(s: Scenario): string {
  const { kind, target, qty } = s.model
  return names[kind] + ' ' + rub(target) + (kind === 'price' ? ' за единицу' : ' на ' + qty + ' ед.')
}

export function risk268(ctx: Context): Insight[] {
  const result: Insight[] = []
  const counts = new Map<string, number>()
  const key = (store: string, sku: string) => JSON.stringify([store, sku])
  for (const { shop, row } of ctx.entries) {
    const id = key(shop.id, row.item.sku)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  for (const { shop, row } of ctx.entries) {
    const { item, before, after } = row
    const { sku } = item
    const id = key(shop.id, sku)
    const count = counts.get(id)
    if (!count) continue
    counts.delete(id)
    const emit = (status: Insight['status'], title: string, detail: string, action: string,
      amount: bigint | null = null) => {
      result.push({ group: 'Разбор', store: shop.id, sku, status, title, detail, action, amount })
    }
    if (count > 1 || !sku.trim() || !shop.id.trim() || shop.partial?.rows.some(r => r.sku === sku) ||
        !row.ready || row.cost === null || row.cost < 0n || item.direct || item.net !== false ||
        item.pair.length !== 2 || item.pair.some(p => p.refunds || p.previous || p.current ||
          !p.qty || !p.sales || p.fee >= p.sales || ![p.qty, p.sales, p.fee, p.ads, p.delivery, p.other]
            .every(n => Number.isSafeInteger(n) && n >= 0))) {
      emit('hold', 'Восстановление вклада не рассчитано',
        count > 1 ? 'Повтор SKU в магазине.' : 'Нужны две полные строки продаж без возвратов.',
        'Сверьте SKU, выкупы, себестоимость и отдельно выделенную комиссию.')
      continue
    }
    const options = [freight(row), budget(row), price(row)].filter((c): c is Choice => c !== null)
    const { list } = guard(shop, row, options)
    if (!list.length) {
      emit('hold', 'Нет расчётного прироста', 'Не найдено положительного сценария по цене, рекламе или доставке.',
        'Сверьте вклад с расходами и условиями предыдущего периода.')
      continue
    }

    // A rounded zero gain can hide a fractional loss. Require the exact volume floor too.
    const best = choose(list.filter(s => s.lost !== null && s.lost >= 1 &&
      s.model.qty > 1 && s.model.after + s.low >= 0n))
    const scenario = best ?? list.reduce((a, b) => b.base > a.base ? b : a)
    const { model, base, low, threshold, lost } = scenario
    const projected = after + base
    const stressed = after + low
    const remaining = before - projected
    emit('model', 'Восстановление вклада в рублях',
      `При ${model.qty} выкупах: ${target(scenario)}. Вклад ${rub(after)} → ${rub(projected)}. ` +
      (remaining > 0n ? `До прежнего вклада не хватает ${rub(remaining)}.` : `Прежний вклад ${rub(before)} достигнут в модели.`),
      'Проверьте одно изменение при прежнем объёме. Эффекты альтернатив не складываются.', base)
    emit('model', 'Стресс-тест: на один выкуп меньше',
      `${model.qty} → ${model.qty - 1} ед. Вклад ${rub(stressed)}, изменение к факту ${rub(low, true)}. Реклама и прочие расходы фиксированы.`,
      'Сверьте, меняются ли доставка и себестоимость пропорционально выкупам.', low)
    if (threshold === null || lost === null) {
      emit('hold', 'Допустимое падение не определено', 'Нет положительного переменного вклада.',
        'Проверьте цену, комиссию и переменные затраты на единицу.')
    } else {
      emit('model', 'Допустимое падение выкупов',
        `До ${lost} из ${model.qty} ед. Минимум ${threshold} ед. для сохранения текущего вклада ${rub(after)}.`,
        'Это не порог безубыточности. Ниже указанного объёма пересчитайте сценарий.')
    }
    if (best) {
      emit('model', 'Устойчивое действие: ' + names[model.kind],
        `Условие: ${target(best)}. При потере одного выкупа вклад ${rub(stressed)}. Спрос не гарантирован.`,
        conditions[model.kind] + ` Остановите тест при объёме ниже ${threshold} ед. за сопоставимый период.`)
    } else {
      emit('hold', 'Устойчивое действие не найдено',
        'При потере одного выкупа не подтверждены одновременно сохранение объёма продаж выше нуля, текущего вклада и отсутствие убытка.',
        'Не запускайте изменение без проверки спроса и переменных затрат.')
    }
  }
  return result
}
