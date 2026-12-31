import type {Econ82} from './economy82'
import type {Insight} from './types250'
import type {Option84} from './options84'
import {formatDriverMoney as rub, roundDriverDivision as round} from './money'

function duration(period:string) {
  const [start,end,...extra] = period.split('/')
  const day = (s:string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s
  if (extra.length || !day(start) || !day(end) || end < start) return 0
  return (Date.parse(end)-Date.parse(start))/86400000+1
}

function issue(a:Econ82,b:Econ82) {
  if (a.sku !== b.sku || a.barcode !== b.barcode || a.pack !== b.pack)
    return 'Сверьте SKU, штрихкод и упаковку: вариант товара изменился.'
  if (!duration(a.period) || duration(a.period) !== duration(b.period) ||
      a.period.slice(-10) >= b.period.slice(0,10))
    return 'Выберите два непересекающихся периода одинаковой длительности.'
  if (a.reason || b.reason) return a.reason || b.reason
  if ([a,b].some(r=>!r.refs.some(s=>s.trim()) || !Number.isSafeInteger(r.sales) || r.sales! <= 0 ||
      !Number.isSafeInteger(r.qty) || r.qty! <= 0))
    return 'Проверьте валовые продажи, проданные штуки и строки XLSX за оба периода.'
  return ''
}

function percent(delta:bigint, base:bigint) {
  const bp = round(delta*10000n,base)
  const value = bp < 0n ? -bp : bp
  return (bp < 0n ? '−' : bp > 0n ? '+' : '') + String(value/100n) + ',' +
    String(value%100n).padStart(2,'0') + '%'
}

export function demandOption84(prior:Econ82, now:Econ82):Option84|null {
  if (issue(prior,now) || !Number.isSafeInteger(now.profit) || now.profit! <= 0 ||
      !Number.isSafeInteger(now.stock) || now.stock! < prior.qty! || prior.qty! <= now.qty!) return null
  const effect = round(BigInt(now.profit!)*BigInt(prior.qty!-now.qty!),BigInt(now.qty!))
  return {label:'Возврат к прежнему объёму',effect,stress:0n,capital:0n,
    action:'Проверьте возможность продать '+prior.qty+' шт. из остатка без скидок и новых расходов.'}
}

export function demand84(rows:Econ82[], store:string):Insight[] {
  const [current,previous] = [...new Set(rows.map(r=>r.period))].sort().reverse()
  const groups = new Map<string,Econ82[]>()
  for (const r of rows) {
    if (r.period !== current && r.period !== previous) continue
    const items = groups.get(r.sku) ?? []
    items.push(r)
    groups.set(r.sku,items)
  }
  const out:Insight[] = []
  for (const [sku,items] of groups) {
    const now = items.find(r=>r.period===current)
    if (!now) continue
    const prior = items.find(r=>r.period===previous)
    const scope = {store,sku,group:'Разбор',amount:null,title:'Спрос и средняя цена'}
    const refs = [...new Set(items.flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const gap = prior && items.length === 2 ? issue(prior,now) :
      'Нужна одна строка SKU за каждый из двух периодов. Сверьте пропуски и повторы.'
    if (!prior || gap) {
      out.push({...scope,status:'hold',detail:current+' · Спрос не оценён.'+source,action:gap})
      continue
    }
    const a = BigInt(prior.qty!), b = BigInt(now.qty!)
    const x = BigInt(prior.sales!), y = BigInt(now.sales!)
    const option = demandOption84(prior,now)
    const stock = items.some(r=>r.stock===0) ? 'Нулевой остаток мог ограничить продажи.' :
      items.some(r=>r.stock===null) ? 'Нет полного среза остатков.' :
      'Остаток на конец периода не подтверждает наличие каждый день.'
    const scenario = option ? ' При прежнем объёме и текущем вкладе на штуку: изменение '+
      rub(option.effect,true)+'. Если объём не восстановится — без прироста.' : ''
    out.push({...scope,status:'model',detail:previous+' → '+current+' · по '+duration(current)+' дн. '+
      'Продано: '+a+' → '+b+' шт. ('+percent(b-a,a)+'). Средняя цена: '+rub(round(x,a))+
      ' → '+rub(round(y,b))+' ('+percent(y*a-x*b,x*b)+'). '+stock+
      ' Это не прогноз и не доказательство влияния цены.'+scenario+source,
      action:option?.action ?? 'Сверьте дни наличия и акции перед проверкой новой цены.'})
  }
  return out
}
