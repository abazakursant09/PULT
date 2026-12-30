import type { Group85 } from './plan85'
import { budget85, type Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import type { Cycle86 } from './types86'
import { candidate85 } from './candidate85'
import { compare86 } from './compare86'
import { base86, stress86 } from './net86'
import { formatDriverMoney as rub } from './money'

export function gap139(goal:bigint|null, contribution:bigint):bigint|null {
  if (typeof goal !== 'bigint' || goal < 0n) return null
  return goal > contribution ? goal-contribution : 0n
}

const days = (p:string) => (Date.parse(p.slice(-10))-Date.parse(p.slice(0,10)))/86400000+1
const source = (refs:string[]) => ' Источник: '+[...new Set(refs.filter(s=>s.trim()))].join('; ')
type Lot = Cycle86 & {market:string;store:string;sku:string;refs:string[]}

export function track139(groups:Group85[],budget:Budget85|null,terms:ReturnType<typeof read86>,
  first:Insight[][],goal:bigint|null=null):Insight[] {
  const group = 'Сценарии вклада'
  const periods = groups[0]?.shop.periods
  const span = periods?.join(' → ') || 'Периоды не заданы'
  const stop = (action:string,store?:string,sku?:string,refs:string[]=[]):Insight[] => [{
    group,store,sku,title:'Сценарии отложены',status:'hold',amount:null,action,
    detail:span+' · Общий расчёт не подтверждён.'+(refs.length?source(refs):'')}]
  if (!periods?.[1] || !periods[0] || new Set(groups.map(g=>g.shop.id)).size!==groups.length ||
      groups.some(g=>!g.shop.id || !g.shop.market || g.duplicate || !g.current.length ||
        g.shop.periods.join('|')!==periods.join('|') || new Set(g.current.map(r=>r.sku)).size!==g.current.length))
    return stop('Сверьте магазины и два общих периода. Уберите повторные строки SKU.')
  if (!budget || [budget.cash,budget.payments,budget.returns,budget.buffer].some(v=>typeof v!=='bigint'||v<0n))
    return stop('Укажите остаток денег, платежи, возвраты и подушку.')
  const {available} = budget85(budget)
  if (!available) return stop('Сначала покройте обязательства и резерв. Свободных денег на закупки нет.')
  const lots:Lot[] = []
  for (const {shop,current,before} of groups) {
    const store = shop.id, time = terms[store]
    if (!Array.isArray(time) || time.length!==2 || time.some(n=>!Number.isInteger(n)||n<0||n>365))
      return stop('Укажите срок поставки и задержку выплаты в днях.',store)
    for (const row of current) {
      const sku = row.sku, old = before.get(sku)
      const refs = [...(old?.refs??[]),...row.refs]
      if (!old || old.period!==periods[0] || row.period!==periods[1])
        return stop('Сверьте продажи одного SKU за оба периода.',store,sku,refs)
      const lot = candidate85(row,old)
      if (typeof lot==='string') return stop(lot,store,sku,refs)
      const shipping = [old,row].map(r=>r.logistics===null || !Number.isSafeInteger(r.logistics) ||
        r.logistics<0 ? null : (BigInt(r.logistics)+BigInt(r.qty!)-1n)/BigInt(r.qty!))
      const [a,b] = shipping
      if (a===null || b===null) return stop('Для стресса подтвердите логистику за оба периода.',store,sku,refs)
      lots.push({...lot,store,refs,market:shop.market,id:JSON.stringify([store,sku]),shipping:a>b?a:b,
        days:Math.max(...periods.map(days)),lead:time[0],lag:time[1]})
    }
  }
  lots.sort((a,b)=>a.id.localeCompare(b.id))
  const refs = source(['Общий бюджет и сроки',...lots.flatMap(l=>l.refs)])
  const out:Insight[] = []
  for (const h of [30,60,90]) {
    const low = compare86(lots,available,h,stress86,true)
    const base = compare86(lots,available,h,base86,true)
    const high = compare86(lots,available,h,{...base86,drop:0},true)
    if (!low || !base || !high) return stop('Не сошёлся журнал сделок. Сверьте сроки и цены.')
    const gain = base.best.gain
    // Faster sales preserve feasibility of the base orders at their original dates.
    const keepBase = high.best.gain < gain
    if (low.best.gain>gain)
      return stop('Сценарии меняют состав партий и не образуют устойчивого диапазона. Сверьте ограничения.')
    out.push({group,status:'model',amount:null,title:'Вклад новых партий · '+h+' дней',
      detail:span+' · Стресс: '+rub(low.best.gain)+', база: '+rub(gain)+', без спада: '+rub(keepBase?gain:high.best.gain)+
        (keepBase?' (сохранён базовый график)':'')+'. Только завершённые циклы.'+refs,
      action:h===30?'Спрос −25% / −10% / без спада. В стрессе выплата позже на 7 дней, логистика +20%, резерв возвратов 5%.':
        'Сравните с меньшим горизонтом. Периоды вложены, суммы не складываются.'})
    if (h!==90) continue
    const gap = gap139(goal,gain)
    out.unshift({group,status:gap===null?'hold':'model',amount:gap,title:'До цели по вкладу · 90 дней',
      detail:span+' · '+(gap===null?'Цель не задана.':'Цель '+rub(goal!)+', не хватает '+rub(gap)+'.')+
        ' До налогов и постоянных расходов, не чистая прибыль.'+refs,
      action:gap===null?'Введите целевой вклад на 90 дней.':'Проверьте расходы вне отчёта. Стартовый капитал не входит в результат.'})
    const initial = new Map(base.best.trades.filter(t=>t.order===0).map(t=>[t.id,t]))
    const allocated = [...initial.values()].reduce((s,t)=>s+t.spend,0n)
    const split = new Map<string,bigint>()
    for (const l of lots) split.set(l.market,(split.get(l.market)??0n)+(initial.get(l.id)?.spend??0n))
    const names:Record<string,string> = {ozon:'Ozon',wildberries:'WB',yandex:'ЯМ'}
    out.push({group,status:'model',amount:null,title:'Первый заказ · распределение по площадкам',
      detail:span+' · '+[...split].map(([m,v])=>(names[m]??m)+': '+rub(v)).join('; ')+
        '. Свободно после заказа: '+rub(available-allocated)+'.'+refs,
      action:'Один лимит после резервов. Не прибавляйте заказ к другим вариантам закупки.'})
    const firstGain = [...initial.values()].reduce((s,t)=>s+t.gain,0n)
    out.push({group,status:'model',amount:null,title:'Повторить закупку или вывести вклад · 90 дней',
      detail:span+' · Если остановиться после первой партии, расчётный вклад '+rub(firstGain)+
        '. При повторных закупках дополнительно '+rub(gain-firstGain,true)+'.'+refs,
      action:'Сравнение с остановкой оборота. До вывода дождитесь выплат и перепроверьте резерв.'})
    for (const l of lots) {
      const t = initial.get(l.id)
      if (!t) continue
      const check = first.some(section=>section.some(r=>r.store===l.store && r.sku===l.sku && r.status==='check'))
      out.push({group,store:l.store,sku:l.sku,status:'model',amount:null,title:'Стартовая партия · '+l.sku,
        detail:span+' · '+t.n+' шт. на '+rub(t.spend)+', выплата к дню '+t.paid+'.'+source(l.refs),
        action:check?'До заказа разберите отмеченные проверки SKU.':'Подтвердите остаток и срок выплаты перед заказом.'})
    }
  }
  return out
}
