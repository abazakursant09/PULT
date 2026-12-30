import { normalize } from './normalize237'
import type { PulseShop } from './types'
import type { Context, Insight } from './types250'

const forms: Record<string, string[]> = {
  wildberries: ['Сводка WB', 'Детализация WB'],
  ozon: ['Начисления Ozon'],
  yandex: ['Заказы ЯМ', 'Взаиморасчёты ЯМ', 'Стоимость услуг ЯМ'],
}

function document(shop: PulseShop): string {
  const have = (shop as PulseShop & { forms?: Record<string, string[]> }).forms
  const names = forms[shop.market] ?? ['Отчёт о продажах и расходах по SKU']
  for (const period of shop.periods) {
    const missing = names.find(name => !have?.[period]?.includes(name))
    if (missing) return 'Проверьте наличие формы «' +
      (missing === 'Взаиморасчёты ЯМ' ? 'О платежах' : missing) + '» за ' + period + '.'
  }
  if(shop.market==='ozon')return 'В принятых начислениях проверьте строки реализации и возвратов с SKU, количеством и суммой за оба месяца. Только по расходам вклад не определить.'
  return 'Сверьте «' + names.join('», «') + '» по SKU, продажам, возвратам и расходам за оба периода.'
}

import {economics451} from './economics451'
export function coverage456(ctx: Context, bridge=economics451(ctx)): Insight[] {
  const ok=new Set(bridge.filter(l=>l.status==='fact').map(l=>JSON.stringify([l.store,l.sku])))
  return ctx.shops.map(shop => {
    const basis = shop.profitBasis ?? []
    const partial = shop.partial?.rows ?? []
    const ids = new Set([...basis, ...partial].map(item => item.sku.trim()).filter(Boolean))
    const entries = ctx.entries.filter(e => e.shop === shop)
    const scope = { store: shop.id, group: 'Разбор', title: 'Экономика товара · ' + shop.label, amount: null }
    let periods = true
    try { normalize(shop.periods, []) } catch { periods = false }
    const ambiguous = ctx.shops.filter(s => s.id === shop.id).length !== 1
    const gaps = new Map<string, string>()
    let ready = 0
    if (ambiguous) gaps.set('Повтор магазина', 'Сверьте идентификаторы магазинов в отчётах.')
    if (!periods) gaps.set('Периоды несопоставимы', 'Добавьте отчёты за два непересекающихся периода равной длины или два полных месяца.')
    if (!ids.size) gaps.set('Нет подтверждённых строк SKU', document(shop))
    if ([...basis, ...partial].some(r => !r.sku.trim())) gaps.set('Пустой SKU', 'Заполните артикулы в детализации продаж.')

    const counts = new Map<string, number>()
    for (const item of basis) counts.set(item.sku.trim(), (counts.get(item.sku.trim()) ?? 0) + 1)
    const incomplete = new Set(partial.map(r => r.sku.trim()))
    const matches = new Map(entries.map(e => [e.row.item, e.row]))
    const repeated = new Set<string>()
    const seen = new Set<string>()
    for (const { row } of entries) {
      if (seen.has(row.item.sku)) repeated.add(row.item.sku)
      seen.add(row.item.sku)
    }
    for (const item of basis) {
      const sku = item.sku.trim()
      if (!sku || incomplete.has(sku)) continue
      const row = matches.get(item)
      if (counts.get(sku) !== 1 || repeated.has(sku)) {
        gaps.set('Дубли SKU', 'Сверьте повторные строки SKU ' + sku + ' с исходной детализацией.')
      } else if (item.direct) {
        gaps.set('Только прямые начисления', 'Для SKU ' + sku + ' добавьте сверку продаж, возвратов и расходов по заказам.')
      } else if (!item.unit.trim() || item.pair?.length !== 2 || !row) {
        gaps.set('Нет связанного расчёта', 'SKU ' + sku + ': ' + document(shop) + ' Обновите расчёт вклада.')
      } else if (typeof row.cost !== 'bigint' || row.cost < 0n) {
        gaps.set('Себестоимость не подтверждена', 'Для SKU ' + sku + ' добавьте закупочную накладную с ценой за ' + item.unit + ' на дату продажи.')
      } else if (!row.ready || typeof row.before !== 'bigint' || typeof row.after !== 'bigint' || !ok.has(JSON.stringify([shop.id,item.sku]))) {
        gaps.set('Вклад не сверён', 'SKU ' + sku + ': ' + document(shop))
      } else if (periods && !ambiguous) ready++
    }
    if (partial.length) {
      const first = partial.find(r => r.missing.some(s => s.trim())) ?? partial[0]
      const missing = first.missing.map(s=>s.trim().replace(/[.;]+$/,'')).filter(Boolean).join('. ')
      gaps.set('Частичные данные: ' + incomplete.size + ' SKU', 'SKU ' + first.sku + ' за ' +
        shop.partial?.period + ': ' + (missing ? missing + '.' : document(shop)))
    }
    return {
      ...scope, status: gaps.size ? 'hold' : 'fact',
      detail: (ids.size ? 'Сверен вклад по SKU: ' + ready + ' из ' + ids.size + ' в доступных строках. ' : '') +
        (gaps.size ? [...gaps.keys()].join('; ') + '.' : 'Полнота ассортимента не подтверждена.'),
      action: gaps.values().next().value ?? 'Сопоставьте перечень SKU с реестром продаж за оба периода.',
    }
  })
}
