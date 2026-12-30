import { freight } from './freight239'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Insight } from './types250'

type Route = {
  sku: string; period: string; order: string; warehouse: string; region: string
  qty: number; delivery: number; ref: string
}
type Lane = { warehouse: string; qty: bigint; cost: bigint; ref: string }
const groupKey = (r: Route) => JSON.stringify([r.sku, r.period, r.region])
const text = (s: string) => typeof s === 'string' && !!s && s.trim() === s

export function routes256(ctx: Context): Insight[] {
  const result: Insight[] = []
  const visited = new Set<string>()
  for (const shop of ctx.shops) {
    const routes = (shop as typeof shop & { routes256?: Route[] }).routes256
    const scope = JSON.stringify([shop.market, shop.id])
    if (!routes?.length || visited.has(scope)) continue
    visited.add(scope)
    const base = { group: 'Склады', store: shop.id }
    const orders = new Map<string, Route>()
    const blocked = new Set<string>()
    let invalid = false
    for (const r of routes) {
      if (!r || ![r.sku, r.period, r.order, r.warehouse, r.region, r.ref].every(text) ||
          !Number.isSafeInteger(r.qty) || r.qty <= 0 ||
          !Number.isSafeInteger(r.delivery) || r.delivery < 0) {
        invalid = true
        if (r) blocked.add(groupKey(r))
        continue
      }
      // A second report reference is not proof of a second shipment.
      const key = JSON.stringify([r.sku, r.order])
      const previous = orders.get(key)
      if (!previous) orders.set(key, r)
      else if (groupKey(previous) !== groupKey(r) || previous.warehouse !== r.warehouse ||
          previous.qty !== r.qty || previous.delivery !== r.delivery) {
        blocked.add(groupKey(previous))
        blocked.add(groupKey(r))
      }
    }
    if (invalid || blocked.size) result.push({
      ...base, title: 'Сверьте строки доставки', status: 'hold', amount: null,
      detail: 'Есть неполные строки или разные данные одного заказа по товару. Затронутые направления исключены.',
      action: 'Сверьте номер заказа, склад, регион, количество и сумму со строкой отчёта.',
    })

    const groups = new Map<string, { sample: Route; lanes: Map<string, Lane> }>()
    for (const r of orders.values()) {
      const key = groupKey(r)
      if (blocked.has(key)) continue
      const group = groups.get(key) ?? { sample: r, lanes: new Map<string, Lane>() }
      const lane = group.lanes.get(r.warehouse) ??
        { warehouse: r.warehouse, qty: 0n, cost: 0n, ref: r.ref }
      lane.qty += BigInt(r.qty)
      lane.cost += BigInt(r.delivery)
      group.lanes.set(r.warehouse, lane)
      groups.set(key, group)
    }

    for (const { sample, lanes } of groups.values()) {
      const { sku, region, period } = sample
      const sorted = [...lanes.values()].sort((a, b) => {
        const diff = a.cost * b.qty - b.cost * a.qty
        return diff < 0n ? -1 : diff > 0n ? 1 : a.warehouse.localeCompare(b.warehouse, 'ru')
      })
      const best = sorted[0]
      const title = `${sku} · ${region} · ${period}`
      const describe = (l: Lane) => `${l.warehouse}: ${rub(l.cost)} за ${l.qty} ед. (≈${rub(round(l.cost, l.qty))}/ед.; ${l.ref})`
      const matches = ctx.entries.filter(e => e.shop.id === shop.id && e.shop.market === shop.market &&
        e.row.item.sku === sku && shop.periods[1] === period &&
        (!shop.profitBasis || shop.profitBasis.includes(e.row.item)))
      const ceiling = matches.length === 1 ? freight(matches[0].row)?.target : null
      const limit = ceiling != null ? ` Предел без убытка по SKU в целом: ${rub(ceiling)}/ед.` : ''
      if (sorted.length === 1) {
        result.push({ ...base, sku, title, amount: null, status: 'fact',
          detail: describe(best) + '. Нет второго склада для сравнения.' + limit,
          action: 'Запросите стоимость доставки того же товара в этот регион с другого склада.' })
        continue
      }
      for (const lane of sorted.slice(1)) {
        // Floor savings only after scaling the exact observed rate to the source volume.
        const saving = (lane.cost * best.qty - best.cost * lane.qty) / best.qty
        const cheaper = saving > 0n
        result.push({
          ...base, sku, title: `${title}: ${lane.warehouse} → ${best.warehouse}`,
          amount: cheaper ? saving : null, status: cheaper ? 'model' : 'check',
          detail: `${describe(lane)}. ${describe(best)}. ` + (cheaper
            ? `Если средняя цена сохранится на ${lane.qty} ед., экономия до доплат — ${rub(saving)}.`
            : 'Разница меньше копейки на весь объём.') + limit,
          action: cheaper
            ? `Подтвердите наличие и тариф. Для экономии доставка с перемещением и хранением должна стоить меньше ${rub(lane.cost)} за ${lane.qty} ед.`
            : 'Не меняйте склад только на основании этой разницы.',
        })
      }
    }
  }
  return result
}
