import type {Quality76} from './quality76'
import type {Insight} from './types250'
import {formatDriverMoney as rub} from './money'

type Lot = {name:string;sold:bigint;returned:bigint;loss:bigint;refs:Set<string>}

function describe(lot:Lot) {
  const rate = (lot.returned * 10000n + lot.sold / 2n) / lot.sold
  const percent = String(rate / 100n) + ',' + String(rate % 100n).padStart(2,'0') + '%'
  return lot.name + ': ' + lot.returned + ' из ' + lot.sold + ' шт. (' + percent +
    '), расходы после возмещения ' + rub(lot.loss)
}

export function lot76(rows:Quality76[], store:string):Insight[] {
  const latest = rows.reduce((p,r)=>r.period > p ? r.period : p, '')
  const groups = new Map<string,Quality76[]>()
  for (const row of rows) {
    if (row.period !== latest) continue
    const items = groups.get(row.sku) ?? []
    items.push(row)
    groups.set(row.sku,items)
  }
  const out:Insight[] = []
  for (const [sku,items] of groups) {
    const scope = {store,sku,group:'Разбор'}
    const lots = new Map<string,Lot>()
    let invalid = false
    for (const row of items) {
      const {lot,supplier,sold,reverse,damage,markdown,reimbursed} = row
      const id = JSON.stringify([supplier,lot])
      if (!lot.trim() || !Number.isSafeInteger(sold) || sold <= 0 || reverse === null ||
          [reverse,damage,markdown,reimbursed].some(n=>!Number.isSafeInteger(n) || n < 0)) {
        invalid = true
        break
      }
      const item = lots.get(id) ?? {name:lot + (supplier ? ' · ' + supplier : ''),
        sold:BigInt(sold),returned:0n,loss:0n,refs:new Set<string>()}
      item.returned++
      if (item.sold !== BigInt(sold) || item.returned > item.sold) invalid = true
      item.loss += BigInt(reverse) + BigInt(damage) + BigInt(markdown) - BigInt(reimbursed)
      for (const ref of row.refs) if (ref.trim()) item.refs.add(ref.trim())
      lots.set(id,item)
    }
    if (invalid) {
      out.push({...scope,status:'hold',amount:null,title:'Партии не сопоставлены',
        detail:latest + ' · Не подтверждены объём продаж или расходы по партии.',
        action:'Сверьте номера партий, продажи, возвраты и расходы по SKU.'})
      continue
    }
    const ranked = [...lots.values()].sort((a,b)=>{
      const diff = b.returned*a.sold - a.returned*b.sold
      if (diff) return diff > 0n ? 1 : -1
      return a.loss === b.loss ? a.name.localeCompare(b.name,'ru') : a.loss > b.loss ? -1 : 1
    })
    const low = ranked[ranked.length-1]
    for (const lot of ranked) {
      const higher = lot.returned*low.sold > low.returned*lot.sold
      const refs = [...new Set([...lot.refs,...(higher ? low.refs : [])])]
      const comparison = higher ? '. Для сравнения: ' + describe(low) :
        ranked.length === 1 ? '. Других партий для сравнения нет' : ''
      out.push({...scope,status:higher ? 'check' : 'fact',amount:lot.loss,
        title:(higher ? 'Выше доля возвратов · ' : 'Возвраты партии · ') + lot.name,
        detail:latest + ' · ' + describe(lot) + comparison + '.' +
          (refs.length ? ' Источник: ' + refs.join('; ') : ''),
        action:higher ? 'Сравните причины возвратов и осмотрите товар из партии. Разница не доказывает вину поставщика.' :
          'Сверьте причины возвратов по актам и проверьте состояние товара.'})
    }
  }
  return out
}
