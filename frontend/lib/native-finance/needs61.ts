import type { PulseShop } from './types'

type Need = { store: string; period: string; document: string; reason: string }
type Shop = PulseShop & { forms?: Record<string, string[]> }
type Requirement = { document: string; reason: string; matches: (name: string) => boolean }

const clean = (s: string) => s.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')
const rules = new Map<string, Requirement[]>([
  ['wildberries', [
    { document: 'Детализация отчёта о реализации',
      reason: 'Для связи продаж, возвратов и удержаний с товарами.',
      matches: s => /детализац|детальн.*отчет|отчет.*по артикулам/.test(s) },
    { document: 'Еженедельный отчёт о реализации',
      reason: 'Для сверки итогов детализации с суммами за неделю.',
      matches: s => !/детализац|детальн|по артикулам/.test(s) &&
        /^сводка wb$|еженедельн|недельн.*свод|свод.*реализац|отчет о реализации/.test(s) },
  ]],
  ['ozon', [
    { document: 'Отчёт о начислениях',
      reason: 'Для сверки комиссии, доставки и других начислений за период.',
      matches: s => /начислен/.test(s) },
    { document: 'Отчёт о реализации товаров',
      reason: 'Для сверки продаж и возвратов с начислениями.',
      matches: s => /реализац/.test(s) && !/позаказн|по заказам/.test(s) },
    { document: 'Позаказный отчёт о реализации товаров',
      reason: 'Для проверки состава реализации по заказам.',
      matches: s => /позаказн|реализац.*по заказам/.test(s) },
  ]],
  ['yandex', [
    { document: 'О платежах', reason: 'Для сверки платежей и денежных возвратов по заказам.',
      matches: s => /платеж/.test(s) },
    { document: 'Акт об оказании услуг', reason: 'Для сверки услуг и стоимости доставки по заказам.',
      matches: s => /(?:акт|отчет|стоимост).*услуг|^услуги$/.test(s) },
  ]],
])

export function needs61(shops: PulseShop[]): Need[] {
  const windows = new Map<string, { store: string; period: string; market: string; names: Set<string> }>()
  for (const shop of shops as Shop[]) {
    const { id: store, market, forms } = shop
    if (!store.trim() || !rules.has(market) || !forms) continue
    for (const period of shop.periods) {
      // An absent manifest is not an explicit empty list of accepted forms.
      if (!period.trim() || !Object.prototype.hasOwnProperty.call(forms, period)) continue
      const accepted = forms[period]
      if (!Array.isArray(accepted) || !accepted.every(name => typeof name === 'string' && name.trim())) continue
      const key = JSON.stringify([store, market, period])
      const window = windows.get(key) ?? { store, market, period, names: new Set<string>() }
      for (const form of accepted) {
        for (const name of form.split(/\s*\+\s*/)) window.names.add(clean(name))
      }
      windows.set(key, window)
    }
  }

  const result: Need[] = []
  for (const { store, market, period, names } of windows.values()) {
    const accepted = [...names]
    const ambiguous = market === 'ozon' && names.has('реализация ozon')
    if (ambiguous) result.push({ store, period, document: 'Уточните вид реализации Ozon',
      reason: 'Реализация загружена, но вид не указан. Сверьте наличие месячного и позаказного отчётов.' })
    for (const { document, reason, matches } of rules.get(market)!) {
      if (ambiguous && /реализации/.test(document)) continue
      if (!accepted.some(matches)) result.push({ store, period, document, reason })
    }
  }
  return result
}
