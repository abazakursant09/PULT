import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import { quality87 } from './quality87'
import { formatDriverMoney as rub } from './money'

type Gate = {status:'fact'|'check'|'hold'; reason:string; sku?:string; delta?:bigint; blocking?:true}
type Row = Econ82 & {noReturn82?:boolean}
const charges = ['commission','ads','logistics','storage','other','refunds'] as const
const fields = ['net','qty','pack','barcode','sales',...charges] as const
const hold = (reason:string,sku?:string):Gate => ({status:'hold',reason,sku})
const block = (reason:string,sku?:string):Gate => ({...hold(reason,sku),blocking:true})

function dates(period:string) {
  if (!/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(period)) return false
  const [a,b] = period.split('/')
  return a<=b && [a,b].every(d=>!d.startsWith('0000') && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10)===d)
}

function evidence(a:string[],b:string[]) {
  const refs = (list:string[]) => new Set((list??[]).filter(s=>typeof s==='string' && s.trim()).map(s=>s.trim()))
  const x=refs(a), y=refs(b)
  return x.size>0 && x.size===y.size && [...x].every(ref=>y.has(ref))
}

export function gate339(g:Group85):Gate {
  const {shop,current} = g
  const period = shop.periods[1]
  if (!shop.id?.trim() || !current.length || shop.partial || shop.periods.length!==2 ||
      !shop.periods.every(dates) || shop.periods[0].slice(-10)>=period.slice(0,10))
    return block('Нужна полная выгрузка магазина за непересекающиеся периоды.')
  if (g.duplicate) return block('Устраните повтор SKU за один период.')
  const raw = shop.native81?.filter(r=>r.period===period)
  const originals = new Map(raw?.map(r=>[r.sku,r]))
  if (!raw || originals.size!==raw.length || raw.length!==current.length)
    return block('Сверьте охват SKU и повторы в исходной выгрузке.')
  const seen = new Set<string>()
  // Проверка площадки не зависит от ввода закупочных цен. Не сворачиваем дельты по магазину.
  let mismatch:Gate|undefined
  for (const r of current as Row[]) {
    const {sku} = r
    if (!sku?.trim() || sku!==sku.trim() || seen.has(sku) || r.period!==period)
      return block('Проверьте SKU, период и повторы строк.',sku)
    seen.add(sku)
    const original = originals.get(sku)
    if (!original || fields.some(k=>(original[k]??null)!==(r[k]??null)) ||
        !evidence(original.refs,r.refs) || !!original.noReturn82!==!!r.noReturn82)
      return block('Сверьте данные SKU и ссылки с исходной выгрузкой.',sku)
    if (charges.some(k=>r[k]!=null && (!Number.isSafeInteger(r[k]) || r[k]!<0)) ||
        (r.sales!=null && (!Number.isSafeInteger(r.sales) || r.sales<0)))
      return block('Проверьте суммы продаж и удержаний в копейках.',sku)
    if (r.sales==null || !Number.isSafeInteger(r.net)) continue
    let delta = BigInt(r.sales)-BigInt(r.net!)
    for (const k of charges) if (r[k]!=null) delta -= BigInt(r[k]!)
    if (delta!==0n && (complete(r,shop.market) || delta<0n))
      mismatch ??= {status:'hold',blocking:true,sku,delta,reason:'Продажи минус удержания не совпали с начислениями на '+
        rub(delta,true)+'. Проверьте корректировки и сторно.'}
  }
  if (mismatch) return mismatch
  let check:Gate|undefined
  for (const r of current as Row[]) {
    const {sku} = r
    if (!Number.isSafeInteger(r.unit) || r.unit!<=0 || !Number.isSafeInteger(r.qty) || r.qty!<=0 ||
        !Number.isSafeInteger(r.cogs) || BigInt(r.unit!)*BigInt(r.qty!)!==BigInt(r.cogs!))
      return hold('Сверьте количество, цену закупки и себестоимость партии.',sku)
    const q = quality87({...r,storage:r.storage??null,other:r.other??null,commission:r.commission??null})
    if (typeof q==='string') return hold(q,sku)
    const noReturns = shop.market==='ozon' && r.noReturn82===true
    if (r.refunds!==0 && !(noReturns && r.refunds==null))
      return hold('Сверьте возвраты и себестоимость исходных продаж.',sku)
    if (r.sales==null) {
      check ??= {status:'check',sku,reason:'Нет валовых продаж для сверки начислений.'}
      continue
    }
    if (!complete(r,shop.market)) check ??= {status:'check',sku,reason:'Неполная разбивка: '+
      q.gaps.join(', ')+'. Сверьте удержания с детализацией.'}
  }
  return check ?? {status:'fact',reason:'Начисления и вклад сверены по каждому SKU.'}
}

function complete(r:Row,market:string) {
  return charges.every(k=>r[k]!=null) || (market==='ozon' && r.noReturn82===true &&
    r.commission!=null && r.ads!=null && r.logistics!=null)
}
