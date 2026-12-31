import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import { trust316 } from './trust316'
import type { Context, Insight } from './types250'

const categories = [
  ['delivery', 'Логистика', 'сравните число отправлений и стоимость доставки на единицу'],
  ['ads', 'Реклама', 'сверьте списания и зачисления по кампаниям с числом выкупов'],
  ['fee', 'Комиссия', 'сверьте ставку с базой начисления по продажам и возвратам'],
  ['other', 'Прочие расходы', 'разберите крупнейшие удержания по услугам и проверьте сторно'],
] as const

function descending(a: bigint, b: bigint) {
  return a === b ? 0 : a > b ? -1 : 1
}

export function drivers406(ctx: Context): Insight[] {
  const result: Insight[] = []
  for (const store of new Set(ctx.shops.map(s => s.id))) {
    const shops = ctx.shops.filter(s => s.id === store)
    const shop = shops[0]
    const entries = ctx.entries.filter(e => e.shop.id === store)
    const [proof] = trust316({ ...ctx, shops, entries })
    const scope = { group: 'Разбор', store }
    if (proof.status !== 'fact' || proof.amount === null) {
      result.push({ ...scope, title: 'Рост расходов не сверён', status: 'hold', amount: null,
        sku: proof.sku, detail: proof.detail, action: proof.action })
      continue
    }

    const { beforeDays, afterDays } = normalize(shop.periods, [])
    const basis = entries.map(e => e.row.item)
    const drivers: Insight[] = []
    for (const [key, label, action] of categories) {
      if (key === 'fee' && basis.some(item => item.net)) {
        result.push({ ...scope, title: 'Комиссия не выделена', status: 'hold', amount: null,
          detail: 'Часть выручки указана после удержания комиссии. Нулевой расход не подтверждён.',
          action: 'Получите валовую выручку и отдельные начисления комиссии за оба периода.' })
        continue
      }
      let before = 0n, after = 0n, growth = 0n, offset = 0n
      const rising: { sku: string; delta: bigint }[] = []
      for (const { sku, pair } of basis) {
        const a = BigInt(pair[0][key]), b = BigInt(pair[1][key])
        before += a
        after += b
        if (b > a) {
          rising.push({ sku, delta: b - a })
          growth += b - a
        } else offset += a - b
      }
      const controls = shop.lines.filter(l => l.key === (key === 'ads' ? 'ads:net' : key) &&
        (l.basis?.[0] !== 'matched' || (l.basis[1] === beforeDays && l.basis[1] === afterDays)))
      const control = controls[0]
      if (control && (controls.length !== 1 || !control.ref?.trim() ||
          !Number.isSafeInteger(control.before) || !Number.isSafeInteger(control.after) ||
          BigInt(control.before) !== before || BigInt(control.after) !== after)) {
        result.push({ ...scope, title: label + ': расхождение с отчётом', status: 'hold', amount: null,
          detail: control.ref || 'Нет однозначной контрольной строки.',
          action: 'Сверьте итог по товарам с исходными строками за оба периода.' })
        continue
      }
      if (!growth) continue
      rising.sort((a, b) => descending(a.delta, b.delta) || a.sku.localeCompare(b.sku))
      const top = rising.slice(0, 3)
      const rest = growth - top.reduce((sum, r) => sum + r.delta, 0n)
      const parts = top.map(r => `SKU ${r.sku}: ${rub(r.delta, true)}`)
      if (rest) parts.push('остальные с ростом: ' + rub(rest, true))
      const net = growth - offset
      const covered = offset < growth ? offset : growth
      drivers.push({ ...scope, status: 'fact', amount: net,
        title: label + (net > 0n ? ' · рост расходов' : ' · рост по SKU перекрыт'),
        detail: `${shop.periods.join(' → ')}: ${rub(before)} → ${rub(after)}. ` +
          `Рост ${rub(growth)} (${parts.join('; ')}). Снижение по другим SKU: ${rub(offset)}, ` +
          `покрыто ${rub(covered)}. Итог: ${rub(net, true)}.` + (control ? ' Источник: ' + control.ref : ''),
        action: `Сначала по SKU ${top[0].sku} ${action}.` })
    }
    drivers.sort((a, b) => descending(a.amount!, b.amount!))
    result.push(...drivers)
    if (!drivers.length && !result.some(r => r.store === store && r.status === 'hold')) {
      result.push({ ...scope, status: 'fact', amount: null, title: 'Рост расходов не выявлен',
        detail: `${shop.periods.join(' → ')}: ни одна из четырёх статей не выросла ни по одному SKU.`,
        action: 'Сверьте объём продаж: снижение общей суммы не доказывает снижение тарифа.' })
    }
  }
  return result
}
