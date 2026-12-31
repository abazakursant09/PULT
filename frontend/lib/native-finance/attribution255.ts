import { campaignContribution, type CampaignProof } from './campaign-contribution'
import { formatDriverMoney as rub, skuMoneyCents } from './money'
import type { Context, Entry, Insight } from './types250'

const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.trim() === v
const refs = (v: unknown) => Array.isArray(v) && v.some(text)
const natural = (v: number) => Number.isSafeInteger(v) && v >= 0

function control(entry: Entry): string {
  const ad = entry.row.item.trial?.ads
  if (!ad || ![ad.control, ad.exposed, ad.attributed, ad.spend].every(natural) ||
      ad.attributed > ad.exposed || !ad.spend) return 'Нет сопоставимого контроля для оценки прироста.'
  // Trial has no campaign ID or window. Never join it on an equal spend or count.
  return 'Отдельный тест SKU: контроль ' + ad.control + ', с показом ' + ad.exposed +
    ', разница ' + (ad.exposed - ad.control) + ', атрибуция ' + ad.attributed +
    '. Связь теста с кампанией не подтверждена.'
}

function verified(proof: CampaignProof, entries: Map<string, Entry>) {
  if (proof.status !== 'verified' || !refs(proof.refs) || !Array.isArray(proof.skus) ||
      typeof proof.spend !== 'string') return null
  const costs: Record<string, string> = Object.create(null)
  for (const part of proof.skus) {
    if (!part || !text(part.sku) || !refs(part.refs) || typeof part.afterAds !== 'string' ||
        typeof part.adSpend !== 'string') return null
    const cost = entries.get(part.sku)?.row.cost
    const spend = skuMoneyCents(part.adSpend)
    if (typeof cost !== 'bigint' || cost < 0n || spend === null || spend < 0n) return null
    costs[part.sku] = String(cost / 100n) + '.' + String(cost % 100n).padStart(2, '0')
  }
  const result = campaignContribution(proof, costs)
  return result && { proof, contribution: result.cents, spend: skuMoneyCents(proof.spend)! }
}

export function attribution255(ctx: Context): Insight[] {
  const insights: Insight[] = []
  for (const shop of ctx.shops) {
    const proofs = (shop as typeof shop & { campaignContribution?: CampaignProof[] }).campaignContribution
    const period = shop.periods[1]
    if (!Array.isArray(proofs) || !text(period) || shop.periods.length !== 2 ||
        ctx.shops.filter(s => s.id === shop.id).length !== 1) continue
    const current = proofs.filter(p => p && p.period === period)
    if (!current.length) continue
    const add = (item: Insight) => insights.push({ ...item, group: 'Реклама', store: shop.id })
    const entries = new Map<string, Entry>()
    const seen = new Set<string>()
    for (const entry of ctx.entries) {
      const { row } = entry
      if (entry.shop.id !== shop.id || entry.shop.market !== shop.market ||
          entry.shop.revision !== shop.revision || entry.shop.periods[1] !== period) continue
      const { sku } = row.item
      if (seen.has(sku)) {
        entries.delete(sku)
        continue
      }
      seen.add(sku)
      if (!row.ready || row.item.direct || shop.partial?.rows.some(r => r.sku === sku)) continue
      if (shop.profitBasis && (!shop.profitBasis.includes(row.item) ||
          shop.profitBasis.filter(item => item.sku === sku).length !== 1)) continue
      entries.set(sku, entry)
    }

    const counts = new Map<string, number>()
    for (const p of current) counts.set(p.id, (counts.get(p.id) ?? 0) + 1)
    const totals = new Map<string, { spend: bigint; units: bigint }>()
    const accepted: NonNullable<ReturnType<typeof verified>>[] = []
    const blocked = new Set<string>()
    for (const proof of current) {
      const result = text(proof.id) && counts.get(proof.id) === 1 ? verified(proof, entries) : null
      if (!result) {
        if (Array.isArray(proof.skus)) for (const part of proof.skus) if (part) blocked.add(part.sku)
        if (counts.delete(proof.id)) add({
          title: 'Не сверена кампания ' + (proof.id || 'без номера'), status: 'hold', amount: null,
          detail: period + ': расход не включён в расчёт предела.',
          action: 'Сверьте уникальность номера, источники, себестоимость и разбивку расхода по SKU.',
        })
        continue
      }
      accepted.push(result)
      for (const part of proof.skus) {
        const sum = totals.get(part.sku) ?? { spend: 0n, units: 0n }
        sum.spend += skuMoneyCents(part.adSpend)!
        sum.units += BigInt(part.retained)
        totals.set(part.sku, sum)
      }
    }

    for (const [sku, sum] of totals) {
      const entry = entries.get(sku)!
      const p = entry.row.item.pair[1]
      if (blocked.has(sku) || !natural(p.ads) || !natural(p.qty) || !natural(p.current) ||
          sum.spend > BigInt(p.ads) || sum.units > BigInt(p.qty - p.current)) {
        blocked.add(sku)
        add({ sku, title: 'Проверить пересечение кампаний', status: 'hold', amount: null,
          detail: period + ': по кампаниям ' + rub(sum.spend) + ', выкупов ' + sum.units + '.',
          action: 'Сверьте выкупы без повторов, возвраты и расходы SKU за тот же период.' })
        continue
      }
      const gap = BigInt(p.ads) - sum.spend
      add({ sku, status: gap ? 'check' : 'fact', title: 'Расход без привязки к кампаниям',
        detail: period + ': по SKU ' + rub(BigInt(p.ads)) + ', по кампаниям ' + rub(sum.spend) +
          ', разница ' + rub(gap) + '. ' + control(entry),
        action: 'Сверьте окна атрибуции и заказы. Выкупы без привязки не обязательно органические.',
        amount: gap })
    }
    for (const { proof, contribution, spend } of accepted) {
      if (proof.skus.some(part => blocked.has(part.sku))) continue
      // afterAds already includes spend. Add it back once for the break-even cap.
      const cap = contribution + spend
      add({ title: 'Предел расходов · ' + proof.id, status: 'model',
        sku: proof.skus.length === 1 ? proof.skus[0].sku : undefined,
        detail: period + ': расход ' + rub(spend) + ', вклад после рекламы ' + rub(contribution) +
          (cap < 0n ? '. Даже без рекламы вклад отрицательный.' : '. До нулевого вклада — ' + rub(cap) + '.') +
          ' При тех же выкупах и затратах.',
        action: cap < 0n ? 'Проверьте цену и себестоимость до возобновления показов.'
          : contribution < 0n ? 'Проверьте снижение расходов на ' + rub(-contribution) + ' в контрольном тесте.'
            : 'Проверьте прирост на контрольной группе. Предел не означает доступный бюджет.',
        amount: cap < 0n ? null : cap })
    }
  }
  return insights
}
