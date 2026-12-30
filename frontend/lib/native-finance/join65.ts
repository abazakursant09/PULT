import {formatDriverMoney, skuMoneyCents} from './money'
import type {PulseShop} from './types'
import type {Context, Insight} from './types250'

// owner_pulse.overview attaches these reports within the store channel.
type Reports = PulseShop & {
  insightPeriods?: unknown
  signals?: {
    portfolio?: {status:string;start:string;end:string;items:{
      sku:string;market:string;revenue:number|null;balance:number|null
    }[]}
    turnover?: {status:string;balances:{sku:string;date:string;units:number}[]}
  }
}

function valid(day:string) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)) return false
  const date = new Date(day + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === day
}

function closing(period:string) {
  if (valid(period + '-01')) {
    const d = new Date(period + '-01T00:00:00Z')
    d.setUTCMonth(d.getUTCMonth()+1, 0)
    return d.toISOString().slice(0,10)
  }
  const [start,end,...rest] = period.split('/')
  return !rest.length && valid(start) && valid(end) && start <= end ? end : null
}

function unique<T extends {sku:string}>(rows:T[]) {
  const map = new Map<string,T|null>()
  for (const row of rows) {
    if (row.sku?.trim()) map.set(row.sku, map.has(row.sku) ? null : row)
  }
  return map
}

export function join65(ctx:Context):Insight[] {
  const result:Insight[] = []
  for (const shop of ctx.shops as Reports[]) {
    if (shop.insightPeriods != null || !shop.signals || !shop.id.trim() ||
        ctx.shops.filter(s=>s.id===shop.id).length!==1) continue
    const {portfolio:p, turnover:t} = shop.signals
    const report = p?.status === 'ok' ? p : undefined
    const period = report ? report.start + '/' + report.end :
      shop.partial?.period ?? shop.periods[shop.periods.length-1]
    const end = period && closing(period)
    if (!end || (shop.periods.length>0 && end!==closing(shop.periods[shop.periods.length-1]))) continue
    const balances = unique(t?.status === 'ok' ? t.balances.filter(b => b.date === end) : [])
    const emit = (sku:string, amount:bigint, label:string, balance?:number|null) => {
      const other = balances.get(sku)
      if (other === null || (balance != null && other && other.units !== balance)) return
      const units = balance ?? other?.units
      if (units == null || !Number.isSafeInteger(units) || units < 0) return
      result.push({store:shop.id, sku, group:'Разбор', status:'fact', amount,
        title:'Продажи и остаток',
        detail:period + ' · ' + label + ': ' + formatDriverMoney(amount) +
          (shop.market==='wildberries'?'. Отчётный остаток (не свободный) на ':'. Доступно на ') + end + ': ' + units + ' шт.',
        action:'Сверьте остаток по SKU перед заказом. Сумма за период — не стоимость запаса.'})
    }
    if (report) {
      for (const [sku,item] of unique(report.items)) {
        if (!item || item.market !== shop.market || item.revenue == null || !Number.isSafeInteger(item.revenue)) continue
        const label = shop.market === 'wildberries' ? 'К перечислению за товар' :
          shop.market === 'yandex' ? 'Платежи за вычетом возвратов' : 'Реализация за вычетом возвратов'
        emit(sku, BigInt(item.revenue), label, item.balance)
      }
    } else if (shop.partial) {
      for (const [sku,row] of unique(shop.partial.rows)) {
        if (!row) continue
        const amount = skuMoneyCents(row.realization)
        if (amount !== null) emit(sku, amount, row.realizationLabel)
      }
    } else if (shop.periods.length === 2) {
      for (const [sku,item] of unique(shop.profitBasis ?? [])) {
        const sales = item?.pair[1]?.sales
        if (item && !item.net && !item.direct && sales != null && Number.isSafeInteger(sales))
          emit(sku, BigInt(sales), 'Продажи')
      }
    }
  }
  return result
}
