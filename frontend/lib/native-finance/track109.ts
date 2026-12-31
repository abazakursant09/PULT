import type { Group85 } from './plan85'
import { budget85, type Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import type { Lot85 } from './types85'
import { candidate85 } from './candidate85'
import { optimize85 } from './optimize85'
import { ratio85 } from './roi85'
import { days86 } from './days86'
import { base86 } from './net86'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

const duration = (p:string) => (Date.parse(p.slice(-10))-Date.parse(p.slice(0,10)))/86400000+1
type Lot = Lot85 & {store:string;days:number;lead:number;lag:number;source:string}

export function track109(groups:Group85[],budget:Budget85|null,terms:ReturnType<typeof read86>):Insight[] {
  const group = 'Оборотный капитал'
  const periods = groups[0]?.shop.periods
  const period = periods?.[1] || 'Период не задан'
  const stop = (action:string):Insight[] => [{group,title:'Расчёт капитала отложен',status:'hold',
    amount:null,detail:period+' · Общий лимит не подтверждён.',action}]
  if (!periods?.[1] || !periods[0] || groups.some(g=>g.duplicate || !g.shop.id || !g.current.length ||
      g.shop.periods.join('|') !== periods.join('|') || new Set(g.current.map(r=>r.sku)).size !== g.current.length ||
      g.current.some(r=>r.period!==period)) || new Set(groups.map(g=>g.shop.id)).size!==groups.length)
    return stop('Уберите повторы магазинов и SKU. Сверьте два общих периода и текущие строки.')
  if (!budget || [budget.cash,budget.payments,budget.returns,budget.buffer].some(v=>typeof v!=='bigint'||v<0n))
    return stop('Укажите деньги, платежи, резерв возвратов и подушку. Подтвердите явные нули.')
  const {reserve,available,shortage} = budget85(budget)
  const {cash,payments,returns,buffer} = budget
  const source = ' Источник: общий бюджет продавца'
  const cards:Insight[] = []
  if (shortage) cards.push({group,title:cash<payments?'Риск кассового разрыва':'Не хватает на резерв',
    status:'check',amount:-shortage,detail:period+' · До полного покрытия не хватает '+rub(shortage)+
      (cash<payments?'. Из них на платежи: '+rub(payments-cash)+'.':'. Платежи покрыты.')+source,
    action:'Отложите вывод и закупки. Сверьте даты списаний: по итоговым суммам день разрыва неизвестен.'})
  cards.push({group,title:'Защищённая сумма',status:'fact',amount:null,
    detail:period+' · Платежи '+rub(payments)+', возвраты '+rub(returns)+', подушка '+rub(buffer)+
      '. Всего нужно защитить '+rub(reserve)+'.'+source,action:'Проверьте, что обязательства не учтены дважды.'})
  const lots:Lot[] = []
  const holds:Insight[] = []
  for (const {shop,current,before} of groups) for (const row of current) {
    const store = shop.id, sku = row.sku, old = before.get(sku)
    const refs = [...new Set([...(old?.refs??[]),...row.refs].filter(s=>s.trim()))]
    const src = refs.length ? ' Источник: '+refs.join('; ') : ''
    const lot = candidate85(row,old)
    const time = terms[store]
    if (typeof lot==='string'||old?.period!==periods[0]||!Array.isArray(time)||time.length!==2||
        time.some(n=>!Number.isInteger(n)||n<0||n>365)) {
      holds.push({group,store,sku,status:'hold',amount:null,title:'Партия вне расчёта',
        detail:period+' · Оборот не подтверждён.'+src,action:typeof lot==='string'?lot:
          old?.period!==periods[0]?'Сверьте предыдущий период.':'Задайте срок поставки и ожидания выплаты.'})
      continue
    }
    lots.push({...lot,store,source:src,lead:time[0],lag:time[1],days:Math.max(duration(period),duration(old.period))})
  }
  lots.sort((a,b)=>a.store.localeCompare(b.store)||a.sku.localeCompare(b.sku))
  const counts = available && lots.length ? optimize85(lots,available) : lots.map(()=>0)
  let spent = 0n
  const orders:Insight[] = []
  lots.forEach((l,i)=>{
    const n = counts?.[i]
    if (!n) return
    const dates = days86({...l,id:JSON.stringify([l.store,l.sku]),shipping:null},n,true,base86)
    const cost = BigInt(n)*l.cost
    spent += cost
    const rate = round(l.gain*100n,l.cost)
    orders.push({group,store:l.store,sku:l.sku,title:'Отдача на рубль закупки',status:'model',amount:null,
      detail:period+' · '+n+' шт. за '+rub(cost)+'. Вклад на 1 ₽: '+(rate?rub(rate):'менее 1 коп.')+
        ' ('+ratio85(l.gain,l.cost)+'). '+(dates?'До выплаты около '+dates.paid+' дн.':'Срок не определён.')+l.source,
      action:'Проверьте спрос и дату выплаты. Меньший вклад двух периодов — не гарантия и не чистая прибыль.'})
  })
  const blocked = !counts || holds.length>0
  cards.push({group,title:'Деньги в обороте',amount:null,status:counts?'model':'hold',
    detail:period+' · В наличии '+rub(cash)+', сверх резерва '+rub(available)+
      (counts?'. На выбранные партии: '+rub(spent)+'.':'. Подбор партий не завершён.')+source,
    action:counts?'Не финансируйте заказ ожидаемыми выплатами.':'Сократите набор вариантов для точного подбора.'})
  cards.push({group,title:'Верхняя граница вывода',status:blocked?'hold':'model',amount:blocked?null:available-spent,
    detail:period+(blocked?' · Есть непроверенные позиции.':' · После резерва и плана не более '+rub(available-spent)+
      '. Это не подтверждение безопасного вывода.')+source,
    action:'Сверьте текущий остаток после прошлых выводов, налоги и календарь платежей до следующей выплаты.'})
  const rank = {check:0,hold:1,fact:2,model:3}
  return [...cards,...holds,...orders].sort((a,b)=>rank[a.status]-rank[b.status])
}
