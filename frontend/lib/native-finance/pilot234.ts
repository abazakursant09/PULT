import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'

const rates = [
  ['logistics', 'Логистика', 'Сверьте тариф, габариты и маршруты.'],
  ['commission', 'Комиссия', 'Проверьте категорию, ставку и базу комиссии.'],
  ['ads', 'Реклама', 'Сравните выкупы и вклад с контрольной группой без рекламы.'],
] as const

export function pilot234(g:Group85, sections:Insight[][], _disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current,before} = g
  const store = shop.id, [previous,period] = shop.periods
  const span = previous+' → '+period+' · '
  const source = (values:string[]) => {
    const refs = [...new Set(values.map(s=>s.trim()).filter(Boolean))]
    return refs.length ? ' Источник: '+refs.join('; ') : ''
  }
  const hold = (action:string, refs:string[], sku?:string):Insight => ({
    store,sku,group:'Разбор',status:'hold',title:'Расходы не сопоставлены',amount:null,
    detail:span+'Изменение ставки не подтверждено.'+source(refs),action,
  })
  if (!store.trim() || g.duplicate || new Set(current.map(r=>r.sku)).size!==current.length)
    return [hold('Сверьте магазин и повторы SKU за каждый период.',current.flatMap(r=>r.refs))]
  try {
    normalize(shop.periods,[])
    if (Date.parse(period.slice(0,10))-Date.parse(previous.slice(-10))!==86400000)
      return [hold('Нужны соседние периоды без пропусков.',current.flatMap(r=>r.refs))]
  } catch {
    return [hold('Сверьте даты: нужны равные интервалы или два полных месяца.',current.flatMap(r=>r.refs))]
  }
  const facts = new Map<string,Insight|null>()
  for (const card of sections[0] ?? []) if (card.store===store && card.sku)
    facts.set(card.sku,facts.has(card.sku)?null:card)

  const cards:Insight[] = []
  for (const row of current) {
    const {sku} = row, old = before.get(sku), fact = facts.get(sku)
    const refs = [...(old?.refs ?? []), ...row.refs]
    if (!old || !sku.trim() || old.sku!==sku || old.period!==previous || row.period!==period ||
        old.barcode!==row.barcode || old.pack!==row.pack ||
        [old,row].some(r=>r.reason || !r.refs.some(s=>s.trim()) || !Number.isSafeInteger(r.qty) || r.qty!<=0 ||
          !Number.isSafeInteger(r.profit)) || fact===null ||
        (fact && (fact.status!=='fact' || fact.amount!==BigInt(row.profit!)))) {
      cards.push(hold(row.reason || old?.reason || 'Сверьте вариант товара, количество, вклад и строки обеих выгрузок.',refs,sku))
      continue
    }
    const a = BigInt(old.qty!), b = BigInt(row.qty!)
    const start = cards.length
    const zero:string[] = []
    for (const [field,label,check] of rates) {
      const x = old[field], y = row[field]
      if (x===null || y===null || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x<0 || y<0) continue
      if (x===0 && y===0) { zero.push(label); continue }
      const prior = BigInt(x), paid = BigInt(y)
      const atVolume = round(prior*b,a)
      let baseline = atVolume
      if (field==='commission') {
        if (![old,row].every(r=>Number.isSafeInteger(r.sales) && r.sales!>r.commission!)) continue
        baseline = round(prior*BigInt(row.sales!),BigInt(old.sales!))
      }
      // Expense change = volume + price mix - saving. Never round unit rates first.
      const saving = baseline-paid
      const metric = field==='commission' ? 'доле комиссии в выручке' : 'норме на штуку'
      const price = field==='commission' ? ', средняя цена '+rub(baseline-atVolume,true) : ''
      const outcome = saving<0n ? 'перерасход' : saving>0n ? 'экономия' : 'без разницы'
      cards.push({store,sku,group:'Разбор',status:saving<0n?'check':'fact',amount:saving,
        title:label+' · '+sku+' · '+outcome,
        detail:span+a+' → '+b+' шт. Расход '+rub(prior)+' → '+rub(paid)+
          '. Изменение расхода: объём '+rub(atVolume-prior,true)+price+', ставка '+rub(paid-baseline,true)+
          '. При прежней '+metric+' расход был бы '+rub(baseline)+'. Результат: '+rub(saving,true)+
          '. Сравнение не доказывает эффект действия.'+source(refs),
        action:check+' Стоп для расширения: при тех же объёме и цене расход выше '+rub(baseline)+
          '. При изменении продаж пересчитайте порог.'})
    }
    if (cards.length===start) cards.push(zero.length ? {store,sku,group:'Разбор',status:'fact',amount:0n,
      title:'Нулевые расходы · '+sku,detail:span+zero.join(', ')+': 0,00 ₽ за оба периода.'+source(refs),
      action:'Не относите отсутствие расхода к эффекту решения.'} :
      hold('Сверьте расходы на логистику, рекламу или комиссию и её базу за оба периода.',refs,sku))
  }
  return cards.sort((a,b)=>a.amount===b.amount ? a.title.localeCompare(b.title,'ru') :
    a.amount===null ? 1 : b.amount===null ? -1 : a.amount<b.amount ? -1 : 1)
}
