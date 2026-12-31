import type { PulseShop } from './types'
import type { Insight } from './types250'

type Section = { name: string; rows: Insight[] }

// decisions62: 22 sections before assort67. Demand is measured in units, not money.
const features = [
  ['вклад', 22, 'Рейтинг товаров'],
  ['цены', 24, 'Тест цены'],
  ['реклама', 25, 'Реклама по SKU'],
  ['спрос', 41, 'Спрос по сезонам'],
  ['закупка', 26, 'Бюджет закупки'],
] as const

export function parity71(shops: PulseShop[], sections: Section[]): Insight[] {
  const counts = new Map<string, number>()
  for (const shop of shops) counts.set(shop.id, (counts.get(shop.id) ?? 0) + 1)
  const coverage = features.map(([, index, name]) => {
    const stores = new Set<string>()
    const section = sections[index]
    if (!section || section.name !== name) return stores
    for (const r of section.rows) {
      if (!r.store || !r.sku?.trim() || counts.get(r.store) !== 1 || r.status === 'hold') continue
      if (index === 41 ? r.status !== 'model' : typeof r.amount !== 'bigint') continue
      if ((index === 24 || index === 26) && r.status !== 'model') continue
      stores.add(r.store)
    }
    return stores
  })
  const common = coverage.filter(stores => shops.every(shop => stores.has(shop.id))).length
  const names: Record<string, string> = { wildberries: 'WB', ozon: 'Ozon', yandex: 'Яндекс Маркет' }
  return shops.map(shop => {
    const ready: string[] = [], missing: string[] = []
    features.forEach(([label], i) => (coverage[i].has(shop.id) ? ready : missing).push(label))
    return {
      store: shop.id, group: 'Разбор', amount: null, status: missing.length ? 'hold' : 'fact',
      title: `${names[shop.market] ?? shop.market} · ${shop.label}: ${ready.length} из 5 расчётов`,
      detail: (ready.length ? 'Есть хотя бы по одному SKU: ' + ready.join(', ') + '.' : 'Нет готовых расчётов по SKU.') +
        (shops.length > 1 ? ` Общих для всех магазинов: ${common} из 5.` : ''),
      action: missing.length ? 'Проверьте данные в разделах: ' + missing.join(', ') + '.' :
        'Сверьте охват товаров. Наличие расчёта не означает, что он доступен для каждого SKU.',
    }
  })
}
