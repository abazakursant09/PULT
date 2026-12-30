import type { Group85 } from './plan85'
import type { Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'
import { quality87 } from './quality87'

const source = (refs: string[]) => {
  const unique = [...new Set(refs.map(s => s.trim()).filter(Boolean))]
  return unique.length ? ' Источник: ' + unique.join('; ') : ''
}
const valid = (n: number | null | undefined): n is number => n != null && Number.isSafeInteger(n) && n >= 0
const min = (a: bigint, b: bigint) => a < b ? a : b

export function track124(groups: Group85[], _budget: Budget85 | null, terms: ReturnType<typeof read86>,
  first: Insight[][]): Insight[] {
  if (!groups.length) return []
  const cards: { rank: number; card: Insight }[] = []
  const push = (rank: number, card: Insight) => cards.push({ rank, card: { ...card, group: 'Реклама', amount: null } })
  const periods = new Set(groups.map(g => g.shop.periods[1]))
  const refs = groups.flatMap(g => g.current.flatMap(r => r.refs))
  const invalid = groups.some(g => g.duplicate || !g.shop.id.trim() || !g.shop.periods[1] ||
    !g.current.length || new Set(g.current.map(r => r.sku)).size !== g.current.length) ||
    new Set(groups.map(g => g.shop.id)).size !== groups.length
  if (invalid) return [{ group: 'Реклама', amount: null, status: 'hold', title: 'Сверьте комплект рекламы',
    detail: [...periods].join(', ') + source(refs), action: 'Нужна одна строка на SKU и один комплект на магазин.' }]

  // Campaign facts are warnings only. Their contribution is already inside SKU results.
  const losses = new Set((first[1] ?? []).filter(c => c.status === 'fact' && c.sku && c.amount !== null && c.amount < 0n)
    .map(c => JSON.stringify([c.store, c.sku])))
  let ceiling = 0n, blocked = periods.size !== 1
  for (const { shop, current, before } of groups) {
    const store = shop.id, [prior, period] = shop.periods
    const lead = terms[store]?.[0]
    let days = 0, comparable = false
    try {
      const span = normalize(shop.periods, [])
      days = span.afterDays
      comparable = span.beforeDays === days && Date.parse(period.slice(0, 10)) - Date.parse(prior.slice(-10)) === 86400000
    } catch { /* Do not infer the exposure window. */ }
    for (const r of current) {
      const { sku, ads, sales, qty, stock, commission } = r
      const old = before.get(sku)
      const add = (rank: number, status: Insight['status'], title: string, detail: string, action: string, pair = false) =>
        push(rank, { store, sku, status, amount: null, title,
          detail: (pair && old ? prior + ' → ' : '') + period + ' · ' + detail +
            source([...(pair && old ? old.refs : []), ...r.refs]), action })
      const quality = quality87(r)
      if (!sku.trim() || r.period !== period || typeof quality === 'string' || !valid(ads) ||
          !valid(qty) || !qty || !valid(sales) || !sales || !days ||
          (old && (old.sku !== sku || old.period !== prior || old.pack !== r.pack || old.barcode !== r.barcode))) {
        blocked = true
        add(1, 'hold', 'Реклама не сверена', 'Нет однозначной базы для лимита.',
          typeof quality === 'string' ? quality : 'Сверьте период, упаковку, штрихкод, продажи и расход на рекламу.')
        continue
      }
      const spend = BigInt(ads), gain = BigInt(r.profit!), units = BigInt(qty)
      const covered = valid(stock) && valid(lead)
      const risk = covered && (stock === 0 || BigInt(stock) * BigInt(days) <= units * BigInt(lead))
      if (!covered) {
        blocked = true
        add(1, 'hold', 'Запас до поставки неизвестен', 'Рост рекламы не рассчитан.',
          'Укажите остаток на конец периода и срок поставки в днях.')
      } else {
        const cover = BigInt(stock) * BigInt(days) / units
        if (risk) add(0, 'model', 'Риск остаться без товара', 'Запас ' + stock + ' шт. на ' + cover +
          ' полных дн., поставка за ' + lead + ' дн. при прежнем темпе.',
          'Не расширяйте показы до подтверждения пополнения. В лимите на повтор заложена пауза.')
        else if (gain + spend > 0n) ceiling += min(spend, gain + spend)
      }

      if (!comparable || !old || typeof quality87(old) === 'string' || !valid(old.ads) ||
          !valid(old.qty) || !old.qty || !valid(old.sales) || !old.sales) {
        add(2, 'hold', 'Насыщение и результат не сверены', 'Нет сопоставимой пары.',
          'Нужны соседние равные периоды с количеством, вкладом и расходом на рекламу.')
      } else {
        const prev = BigInt(old.ads), delta = gain - BigInt(old.profit!)
        const cap = prev + BigInt(old.profit!)
        const weaker = spend > prev && (qty <= old.qty || delta <= 0n ||
          spend * BigInt(old.qty) > prev * units && prev > 0n)
        const linkedLoss = losses.has(JSON.stringify([store, sku]))
        add(weaker || linkedLoss ? 1 : 4, weaker || linkedLoss ? 'check' : 'fact',
          weaker ? 'Возможное насыщение рекламы' : 'Проверка следующего периода',
          'Расход ' + rub(prev) + ' → ' + rub(spend) + ', продажи ' + old.qty + ' → ' + qty +
          ' шт., изменение вклада ' + rub(delta, true) + '. ' +
          (cap < 0n ? 'Раньше и без рекламы был минус.' :
            'К прошлому порогу безубыточности ' + rub(cap) + ': ' + rub(spend - cap, true) + '.') +
          ' Это не утверждённый план и не эффект рекламы.',
          (linkedLoss ? 'Сверьте убыточную кампанию. ' : '') +
          'Проверьте цену, наличие и сезонность на контрольной группе.', true)
      }

      if (!covered || risk) continue
      if (!valid(commission) || commission >= sales || !ads) {
        add(3, 'hold', 'Реклама или скидка', 'Нет базы для замены расходов.',
          'Сверьте положительный рекламный расход и отдельную комиссию ниже выручки.')
        continue
      }
      const gross = BigInt(sales), fee = BigInt(commission)
      const price = round(gross * 95n, units * 100n)
      const discounted = price * units
      if (price <= 0n || discounted >= gross) {
        add(3, 'hold', 'Скидка не рассчитана', 'Округление меняет условие теста.', 'Сверьте цену за штуку.')
        continue
      }
      const discountCost = gross - discounted - fee + round(discounted * fee, gross)
      const alternative = gain + spend - discountCost
      add(3, 'model', 'Реклама или скидка 5%', 'С рекламой вклад ' + rub(gain) +
        '. Вместо рекламы цена ' + rub(price) + ' за шт.: вклад ' + rub(alternative) +
        ', разница ' + rub(alternative - gain, true) + '. При том же объёме, доле комиссии и прочих затратах.',
        'Сравните варианты на отдельных группах. Продажи после отключения рекламы неизвестны.')
    }
  }
  push(2, { title: 'Общий потолок рекламы на повтор', status: blocked ? 'hold' : 'model', amount: null,
    detail: [...periods].join(', ') + ' · ' + (blocked ? 'Нет единой сверенной базы.' :
      rub(ceiling) + ' по всем магазинам. По SKU — не выше прежнего расхода и предела безубыточности. При риске дефицита — ноль.') +
      source(refs),
    action: blocked ? 'Сверьте общий период, остатки, сроки и расходы всех магазинов.' :
      'Задайте отдельный лимит рекламы в этих пределах. Это не свободные деньги на закупку.' })
  return cards.sort((a, b) => a.rank - b.rank).map(x => x.card)
}
