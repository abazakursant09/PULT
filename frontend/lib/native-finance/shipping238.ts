import { normalize } from './normalize237'
import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Finding } from './types238'

function rub(value: bigint): string {
  const abs = value < 0n ? -value : value
  return (value < 0n ? '−' : '') + (abs / 100n) + ',' + String(abs % 100n).padStart(2, '0') + ' ₽'
}

// Delivery charges come from the report, not from the calculated contribution.
export function shipping(shop: PulseShop, _rows: Row236[]): Finding[] {
  const basis = shop.profitBasis
  const periods = shop.periods.join(' → ')
  const findings: Finding[] = []
  if (!basis?.length) {
    const lines = shop.lines.filter(line => line.key === 'delivery')
    if (lines.length !== 1) return []
    const { before, after, ref, key, title } = lines[0]
    if (!ref.trim() || before < 0 || after < 0) return []
    const { metrics, beforeDays, afterDays } = normalize(shop.periods, [
      { key, label: title, before, after, direction: 'up', ref },
    ])
    const amount = after - metrics[0].before
    if (amount <= 0) return []
    return [{
      id: JSON.stringify([shop.id, 'shipping', null, key]), kind: 'shipping', sku: null,
      level: 'change', amount, title: 'Выросли расходы на логистику магазина',
      detail: 'Сравнение по дням: первый период (' + beforeDays + ' дн.) пересчитан на ' +
        afterDays + ' дн. Запросите детализацию по SKU и сверьте количество и начисления.',
      ref: ref + ' · ' + periods, tab: 1,
    }]
  }

  const { beforeDays, afterDays } = normalize(shop.periods, [])
  const seen = new Set<string>()
  for (const { sku, unit, pair } of basis) {
    const identity = JSON.stringify([sku, unit])
    if (seen.has(identity)) throw new Error('Сверьте повтор строки логистики по SKU ' + sku + '.')
    seen.add(identity)
    const [a, b] = pair
    if (!sku.trim() || ![a.delivery, b.delivery].every(n => Number.isSafeInteger(n) && n >= 0)) continue
    const amount = b.delivery - a.delivery
    if (amount <= 0) continue
    let detail = 'Недостаточно данных о количестве для разделения роста расходов.'
    if ([a.qty, b.qty].every(n => Number.isSafeInteger(n) && n > 0)) {
      const qty = BigInt(a.qty)
      const baseline = (BigInt(a.delivery) * BigInt(b.qty) + qty / 2n) / qty
      const volume = baseline - BigInt(a.delivery)
      const unitCost = BigInt(b.delivery) - baseline
      detail = 'Количество: ' + a.qty + ' → ' + b.qty + ' ' + unit +
        '. Изменение за счёт объёма: ' + rub(volume) +
        '; за счёт изменения средних расходов на единицу: ' + rub(unitCost) + '.'
    }
    if (beforeDays !== afterDays) detail += ' Сравниваются суммы за месяцы разной длины.'
    findings.push({
      id: JSON.stringify([shop.id, 'shipping', sku, unit]), kind: 'shipping', sku,
      level: 'change', amount, title: 'Выросли расходы на логистику по SKU ' + sku,
      detail: detail + ' Сверьте количество и начисления по операциям доставки за оба периода.',
      ref: 'Логистика по SKU ' + sku + ' · ' + unit + ' · ' + periods, tab: 1,
    })
  }
  return findings
}
