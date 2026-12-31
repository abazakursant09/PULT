import { source350 } from './source350'
import { skuMoneyCents } from './money'
import type { Context, Insight } from './types250'

// source350 contains report observations, not a ledger of unique transactions.
type Check = Insight & {referenceCents?:bigint}
export function charges461(ctx: Context): Check[] {
  const result: Check[] = []
  const ids = new Set<string>()
  const duplicates = new Set<string>()
  for (const shop of ctx.shops) {
    if (ids.has(shop.id)) duplicates.add(shop.id)
    ids.add(shop.id)
  }
  for (const shop of ctx.shops) {
    if (!shop.id.trim() || duplicates.has(shop.id)) continue
    const seen = new Set<string>()
    const lines = new Map<string, Insight[]>()
    const invalid = new Set<string>()
    const emit = (sku: string | undefined, title: string, detail: string, action: string) =>
      result.push({ group: 'Разбор', store: shop.id, sku, status: 'check', title, detail, action, amount: null })

    for (const r of source350({ ...ctx, shops: [shop] })) {
      const { title, detail, sku } = r
      if (r.status === 'hold' || !sku?.trim() || typeof detail !== 'string') continue
      const id = JSON.stringify([sku, title, detail, r.amount?.toString()])
      if (seen.has(id)) continue
      seen.add(id)
      if (shop.market === 'wildberries' &&
          (title === 'WB · Разница по SKU' || title === 'WB · Начисления без полной сверки')) {
        const [basis, refs] = detail.split('Источники: ')
        const charge = /(?:^|\. )Удержания: (\d+,\d{2} ₽)\./.exec(basis)
        if (!refs?.trim() || !charge || (skuMoneyCents(charge[1]) ?? 0n) <= 0n) continue
        emit(sku, 'WB · Сверить основание удержаний', detail,
          'Сопоставьте удержания с детализацией и сторно по ID операций. Ссылки относятся ко всей карточке SKU, не к отдельному списанию.')
      } else if (shop.market === 'yandex' && title === 'Неполная сверка услуг ЯМ' && r.status === 'check') {
        emit(sku, 'Яндекс Маркет · Услуги сверены не полностью', detail,
          'Сопоставьте услуги и компенсации с актом. Не распределяйте остаток по SKU без связи с операциями.')
      } else if (shop.market === 'ozon' && title === 'Отдельная строка начислений Ozon') {
        const match = /^(\d{4}-(?:0[1-9]|1[0-2])), строка ([1-9]\d*): (.+) · ([−-]?\d+,\d{2} ₽)\.$/.exec(detail)
        if (!match) continue
        const address = match[1] + ':' + match[2]
        if (r.amount === null || skuMoneyCents(match[4]) !== r.amount) {
          invalid.add(address)
          continue
        }
        const records = lines.get(address) ?? []
        records.push(r)
        lines.set(address, records)
      }
    }

    const repeated = new Map<string, Insight[]>()
    for (const [address,records] of lines) {
      if(invalid.has(address))continue
      if (records.length > 1) {
        emit(undefined, 'Ozon · Расхождение по номеру строки',
          records.map(r => 'SKU ' + r.sku + ': ' + r.detail).join(' '),
          'Сверьте файл и версию отчёта. Не складывайте разные сведения об одной строке.')
        continue
      }
      const r = records[0]
      if (r.amount === null || r.amount >= 0n) continue
      // Keep the exact month, SKU, operation label and signed amount; omit only the line number.
      const fingerprint = JSON.stringify([r.sku, r.detail.replace(/, строка \d+:/, ':')])
      const matches = repeated.get(fingerprint) ?? []
      matches.push(r)
      repeated.set(fingerprint, matches)
    }
    for (const matches of repeated.values()) {
      if (matches.length < 2) continue
      result.push({group:'Разбор',status:'check',store:shop.id,sku:matches[0].sku,
        title:'Ozon · Совпадают основание и сумма в разных строках',amount:null,
        referenceCents:-matches[0].amount!,
        detail:matches.map(r => r.detail).join(' '),
        action:'Сверьте ID начислений, заказы и сторно. Совпадение строк не доказывает повторное списание.'})
    }
  }
  return result
}
