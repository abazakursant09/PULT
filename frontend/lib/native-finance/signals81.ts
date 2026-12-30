import type { Row81 } from './native81'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'

function valid(n:number|null):n is number {
  return n !== null && Number.isSafeInteger(n) && n >= 0
}

export function signals81(rows:Row81[], store:string):Insight[] {
  const groups = new Map<string,Row81[]>()
  for (const row of rows) {
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku,group)
  }
  const result:Insight[] = []
  for (const [sku,group] of groups) {
    const [b,a,older] = group.sort((x,y) => y.period.localeCompare(x.period))
    const pair = a ? [a,b] : [b]
    const refs = [...new Set(pair.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const scope = {store,sku,group:'Разбор'}
    const dates = pair.map(r => r.period).join(' → ')+'. '
    const hold = (title:string,action:string) => result.push({...scope,title,status:'hold',
      amount:null,detail:dates+'Сравнение не подтверждено.'+source,action})
    if (!a || older?.period === a.period || !store.trim() || !sku.trim() ||
        pair.some(r => !r.refs.some(s => s.trim())) ||
        (a.barcode && b.barcode && a.barcode !== b.barcode) ||
        (a.pack !== null && b.pack !== null && a.pack !== b.pack)) {
      hold('Не хватает сопоставимых строк','Сверьте SKU, упаковку и строки двух отчётов без дублей.')
      continue
    }
    let days
    try {
      days = normalize([a.period,b.period],[])
    } catch {
      hold('Периоды несопоставимы','Выберите непересекающиеся периоды равной длины или два полных месяца.')
      continue
    }

    if (valid(a.sales) && valid(b.sales) && valid(a.qty) && valid(b.qty) && a.qty && b.qty) {
      const x = BigInt(a.sales), y = BigInt(b.sales), n = BigInt(a.qty), m = BigInt(b.qty)
      const diff = y*n-x*m
      if (diff !== 0n) {
        const delta = round(diff,n*m)
        result.push({...scope,status:'fact',amount:delta || null,
          title:'Средняя цена продажи '+(diff > 0n ? 'выросла' : 'снизилась'),
          detail:dates+'Валовые продажи за штуку: '+rub(round(x,n))+' → '+rub(round(y,m))+
            '. Изменение: '+(delta ? rub(delta,true) : 'менее 1 коп.')+
            ' за шт. Изменение цены продавцом не подтверждено.'+source,
          action:'Сверьте цены выкупа и скидки по строкам продаж за оба периода.'})
      }
    } else hold('Средняя цена не определена','Проверьте валовые продажи и число проданных единиц в обоих отчётах.')

    if (valid(a.ads) && valid(b.ads)) {
      const before = BigInt(a.ads), after = BigInt(b.ads)
      if (before !== after) result.push({...scope,status:'fact',amount:after-before,
        title:'Расходы на рекламу '+(after > before ? 'выросли' : 'снизились'),
        detail:dates+'За период: '+rub(before)+' → '+rub(after)+' ('+rub(after-before,true)+'). '+
          (days.beforeDays !== days.afterDays ? 'В месяцах разное число дней. ' : '')+
          'Изменение бюджета и влияние на продажи не подтверждены.'+source,
        action:'Сверьте списания и корректировки по кампаниям за оба периода.'})
    } else hold('Расходы на рекламу не сопоставлены','Нужны суммы рекламы по SKU за оба периода, включая явный ноль.')
  }
  return result
}
