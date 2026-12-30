import { budget85, type Budget85 } from './budget85'
import { campaignContribution, type CampaignProof } from './campaign-contribution'
import { formatDriverMoney as rub, skuMoneyCents } from './money'
import type { Group85 } from './plan85'
import { quality87 } from './quality87'
import { ratio85 } from './roi85'
import type { read86 } from './terms86'
import type { Insight } from './types250'

const source = (refs: string[]) => {
  const unique = [...new Set(refs.map(s => s.trim()).filter(Boolean))]
  return unique.length ? ' Источник: ' + unique.join('; ') : ''
}
const min = (a: bigint, b: bigint) => a < b ? a : b
type Lane = { store: string; sku: string; spend: bigint; gain: bigint; refs: string[]; linked: boolean; stock: boolean }

export function track94(groups: Group85[], budget: Budget85 | null, _terms: ReturnType<typeof read86>): Insight[] {
  if (!groups.length) return []
  const cards: { priority: number; card: Insight }[] = []
  const add = (priority: number, card: Insight) => cards.push({ priority, card: { ...card, group: 'Реклама' } })
  const lanes: Lane[] = []
  const periods = new Set(groups.map(g => g.shop.periods[1]))
  const stores = new Set(groups.map(g => g.shop.id))
  if (stores.size !== groups.length) return [{ group: 'Реклама', status: 'hold', amount: null,
    title: 'Повтор магазина', detail: [...periods].join(', ') + source(groups.flatMap(g => g.current.flatMap(r => r.refs))),
    action: 'Оставьте одну выгрузку каждого магазина за период.' }]
  let blocked = periods.size !== 1
  for (const { shop, current, duplicate } of groups) {
    const store = shop.id, period = shop.periods[1]
    const hold = (action: string, refs: string[], sku?: string) => add(2, {
      store, sku, status: 'hold', amount: null, title: 'Реклама: нужна сверка',
      detail: (period || 'Период не указан') + ' · Расчёт отложен.' + source(refs), action,
    })
    const products = new Map(current.map(r => [r.sku, r]))
    if (duplicate || !period || !store.trim() ||
        !current.length || products.size !== current.length || current.some(r => r.period !== period)) {
      blocked = true
      hold('Сверьте магазин, период и уникальные строки SKU.', current.flatMap(r => r.refs))
      continue
    }
    const proofs = ((shop as typeof shop & { campaignContribution?: CampaignProof[] }).campaignContribution ?? [])
      .filter(p => p.period === period)
    const counts = new Map<string, number>()
    for (const p of proofs) counts.set(p.id, (counts.get(p.id) ?? 0) + 1)
    const costs: Record<string, string> = Object.create(null)
    const available = new Map<string, Lane>()
    for (const r of current) {
      const { sku, ads, sales, profit, unit } = r
      const quality = quality87(r)
      if (typeof quality === 'string' || !sku.trim() || ads === null || sales === null ||
          sales <= 0 || profit === null || !Number.isSafeInteger(unit) || unit === null || unit < 0 ||
          BigInt(unit) * BigInt(r.qty!) !== BigInt(r.cogs!)) {
        blocked = true
        hold(typeof quality === 'string' ? quality : 'Сверьте продажи, расход на рекламу и себестоимость единицы.', r.refs, sku)
        continue
      }
      const cost = BigInt(unit)
      costs[sku] = String(cost / 100n) + '.' + String(cost % 100n).padStart(2, '0')
      const spend = BigInt(ads), gain = BigInt(profit), cap = spend + gain
      const lane = { store, sku, spend, gain, refs: [...r.refs], linked: false, stock: (r.stock ?? 0) > 0 }
      lanes.push(lane)
      available.set(sku, lane)
      const limit = cap < 0n ? 'Даже без рекламы дефицит ' + rub(-cap) :
        'До нулевого вклада: ' + rub(cap) + ', ДРР ' + ratio85(cap, BigInt(sales))
      add(gain < 0n ? 0 : 5, { store, sku, status: 'model', amount: null,
        title: gain < 0n ? 'Отрицательный вклад после рекламы' : 'Предельная ДРР товара',
        detail: period + ' · Реклама ' + rub(spend) + ', ДРР ' + ratio85(spend, BigInt(sales)) +
          ', вклад ' + rub(gain, true) + '. ' + limit + '. При тех же продажах и расходах.' + source(r.refs),
        action: gain < 0n ? 'Проверьте ставки и затраты. Минус SKU не доказывает вину рекламы.' :
          'Сверьте лимит со ставками. Это доля всех продаж SKU, не выручка кампании.' })
    }

    // Reconcile all campaigns before accepting any one of them. Never spread an unmatched remainder.
    const totals = new Map<string, { spend: bigint; units: bigint; gain: bigint }>()
    const accepted: Insight[] = []
    let conflict = false
    for (const p of proofs) {
      const valid = p.id.trim() && counts.get(p.id) === 1 && source(p.refs) &&
        p.skus.every(s => available.has(s.sku) && (skuMoneyCents(s.adSpend) ?? -1n) >= 0n)
      const calc = valid ? campaignContribution(p, costs) : null
      if (!calc) { conflict = true; continue }
      for (const part of p.skus) {
        available.get(part.sku)!.refs.push(...p.refs, ...part.refs)
        const total = totals.get(part.sku) ?? { spend: 0n, units: 0n, gain: 0n }
        total.spend += skuMoneyCents(part.adSpend)!
        total.units += BigInt(part.retained)
        total.gain += skuMoneyCents(part.afterAds)! - BigInt(products.get(part.sku)!.unit!) * BigInt(part.retained)
        totals.set(part.sku, total)
      }
      accepted.push({ store, sku: p.skus.length === 1 ? p.skus[0].sku : undefined,
        title: 'Кампания ' + p.id + (calc.cents < 0n ? ' · минус' : ''), status: 'fact', amount: calc.cents,
        detail: period + ' · Расход ' + p.spend + ', вклад связанных выкупов после рекламы и закупки ' +
          rub(calc.cents, true) + '. Не прибавлять к SKU.' +
          source([...p.refs, ...p.skus.flatMap(s => [...s.refs, ...products.get(s.sku)!.refs])]),
        action: calc.cents < 0n ? 'Не расширяйте кампанию до сверки убыточных заказов.' :
          'Проверьте прирост на контрольной группе. Связь с выкупом не доказывает эффект.' })
    }
    for (const [sku, total] of totals) {
      const lane = available.get(sku)!
      if (total.spend > lane.spend || total.units > BigInt(products.get(sku)!.qty!)) conflict = true
      lane.linked = total.spend === lane.spend && lane.spend > 0n &&
        (lane.gain > 0n ? total.gain > 0n : total.gain < 0n)
    }
    if (conflict) {
      blocked = true
      hold('Проверьте дубли кампаний, расходы и связанные выкупы по SKU.', proofs.flatMap(p => p.refs))
    } else {
      for (const card of accepted) add(card.amount! < 0n ? 1 : 4, card)
      for (const lane of available.values()) {
        const gap = lane.spend - (totals.get(lane.sku)?.spend ?? 0n)
        if (gap > 0n) hold('Свяжите с кампаниями расход ' + rub(gap) + ' по выкупам за этот период.', lane.refs, lane.sku)
      }
    }
  }
  const refs = source(lanes.flatMap(l => l.refs))
  const period = [...periods].join(', ')
  if (lanes.length && (blocked || !budget || Object.values(budget).some(n => typeof n !== 'bigint' || n < 0n))) {
    add(2, { status: 'hold', amount: null, title: 'Общий рекламный бюджет не рассчитан',
      detail: period + refs, action: blocked ? 'Сверьте периоды и строки магазинов.' : 'Задайте деньги, обязательства и резервы.' })
  } else if (lanes.length && budget) {
    const { available, reserve } = budget85(budget)
    const spent = lanes.reduce((sum, l) => sum + l.spend, 0n)
    const limit = min(available, spent)
    const donors = lanes.filter(l => l.linked && l.gain < 0n)
    const destinations = lanes.filter(l => l.linked && l.stock && l.gain > 0n)
      .sort((a, b) => a.gain === b.gain ? 0 : a.gain > b.gain ? -1 : 1)
    const released = donors.reduce((sum, l) => sum + min(l.spend, -l.gain), 0n)
    // Cover the portfolio shortfall first. Each freed kopeck can move only once.
    let free = released - (spent - limit)
    const moves: string[] = []
    for (const target of destinations) {
      if (free <= 0n) break
      const transfer = min(free, target.gain)
      moves.push(target.store + ' / ' + target.sku + ': ' + rub(transfer))
      free -= transfer
    }
    add(limit < spent ? 1 : 3, { status: 'model', amount: null, title: 'Лимит рекламы без роста расходов',
      detail: period + ' · После резервов ' + rub(reserve) + ' доступно ' + rub(available) +
        '. Прежний расход ' + rub(spent) + ', потолок повтора ' + rub(limit) + '.' +
        (spent > limit ? ' Сократить минимум на ' + rub(spent - limit) + '.' : '') + refs,
      action: 'Это общий предел, не отдельные деньги сверх закупок. Не расходуйте резерв.' })
    add(3, { status: moves.length ? 'model' : 'hold', amount: null, title: 'Перераспределение внутри лимита',
      detail: period + ' · ' + (moves.length ? 'Снизить расходы: ' +
        donors.map(l => l.store + ' / ' + l.sku + ': ' + rub(min(l.spend, -l.gain))).join('; ') +
        '. На тест до: ' + moves.join('; ') + '.' : 'Нет подтверждённой пары с доступной суммой после резервов.') + refs,
      action: 'Сверьте привязку кампаний и остатки. Меняйте ставки только в контрольном тесте, прирост не гарантирован.' })
  }
  return cards.sort((a, b) => a.priority - b.priority).map(r => r.card)
}
