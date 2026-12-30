import type { Group85 } from './plan85'
import { budget85, type Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import type { Lot85 } from './types85'
import { candidate85 } from './candidate85'
import { optimize85 } from './optimize85'
import { supplier87 } from './supplier87'
import { normalize } from './normalize237'
import { formatDriverMoney as rub, roundDriverDivision } from './money'

const source = (refs:string[]) => {
  const list = [...new Set(refs.map(s => s.trim()).filter(Boolean))]
  return list.length ? ' Источник: ' + list.join('; ') : ''
}
const valid = (n:number|null):n is number => n !== null && Number.isSafeInteger(n) && n >= 0

export function track99(groups:Group85[], budget:Budget85|null, terms:ReturnType<typeof read86>):Insight[] {
  if (!groups.length) return []
  const cards:{priority:number; card:Insight}[] = []
  const add = (priority:number, card:Insight) => { cards.push({priority,card}) }
  const periods = groups[0].shop.periods
  const span = periods.join(' → ') + ' · '
  const stop = (action:string):Insight[] => [{status:'hold',amount:null,title:'План закупок остановлен',
    detail:span+'Нет единой базы для распределения денег.',action}]
  if (new Set(groups.map(g=>g.shop.id)).size !== groups.length || groups.some(g=>g.duplicate ||
    new Set(g.current.map(r=>r.sku)).size !== g.current.length))
    return stop('Уберите повтор магазина или SKU за период.')
  if (groups.some(g=>g.shop.periods.join('|')!==periods.join('|')))
    return stop('Сверьте периоды магазинов.')
  let days:number
  try {
    const {beforeDays,afterDays} = normalize(periods,[])
    days = Math.max(beforeDays,afterDays)
  } catch { return stop('Нужны два сопоставимых непересекающихся периода.') }
  const funds = budget && [budget.cash,budget.payments,budget.returns,budget.buffer]
    .every(v=>typeof v==='bigint' && v>=0n) ? budget85(budget) : null
  type Meta = {store:string;sku:string;refs:string[];match:string;detail:string}
  const buys:(Meta & Lot85 & {due:string})[] = []
  const excess:(Meta & {left:number})[] = []
  const identities = new Map<string,number>()
  for (const {shop,current,before} of groups) for (const r of current) {
    const old = before.get(r.sku)
    const refs = [...(old?.refs??[]),...r.refs]
    const scope = {store:shop.id,sku:r.sku,amount:null,group:'Разбор'}
    const hold = (action:string, detail='Потребность не подтверждена.') =>
      add(2,{...scope,status:'hold',title:'Сверить запас',detail:span+detail+source(refs),action})
    if (!old || !r.sku.trim() || old.sku!==r.sku || r.period!==periods[1] || old.period!==periods[0] ||
        old.barcode!==r.barcode || old.pack!==r.pack || ![old,r].every(x=>x.refs.some(s=>s.trim()))) {
      hold('Сверьте SKU, штрихкод, упаковку и строки обеих выгрузок.')
      continue
    }
    const match = r.barcode?.trim() && valid(r.pack) && r.pack ? JSON.stringify([r.barcode,r.pack]) : ''
    const identity = JSON.stringify([shop.id,match])
    identities.set(identity,(identities.get(identity)??0)+1)
    if (!valid(r.stock) || !valid(old.qty) || !valid(r.qty) || !old.qty || !r.qty || !r.stock || old.stock===0) {
      hold('Проверьте продажи за оба периода, остаток и дни наличия товара.')
      continue
    }
    const demand = Math.min(old.qty,r.qty)
    const cover = (BigInt(r.stock)*BigInt(days)+BigInt(demand)-1n)/BigInt(demand)
    const date = (offset:number) => {
      const t = Date.parse(r.period.slice(-10))+offset*86400000
      return Number.isFinite(t) && t<=253402214400000 ? new Date(t).toISOString().slice(0,10) : null
    }
    const end = date(Number(cover))
    const detail = 'Остаток '+r.stock+' шт. При '+demand+' продажах за '+days+' дн. запас иссякнет '+
      (end??('через '+cover+' дн.'))+'. '
    const meta = {store:shop.id,sku:r.sku,refs,match,detail}
    const surplus = r.stock-Math.max(old.qty,r.qty)
    if (surplus>0) {
      const storage = valid(r.storage) ? roundDriverDivision(BigInt(r.storage)*BigInt(surplus),BigInt(r.stock)) : null
      const cost = valid(r.unit) ? ' Связано в товаре '+rub(BigInt(r.unit)*BigInt(surplus))+'.' : ''
      const fee = storage===null ? ' Нет суммы хранения по SKU.' :
        ' Хранение за период '+rub(BigInt(r.storage!))+', оценка доли излишка '+rub(storage)+' пропорционально конечному остатку, не тариф.'
      excess.push({...meta,left:surplus})
      add(1,{...scope,status:storage===null?'hold':'model',title:'Излишек: '+surplus+' шт.',
        detail:span+detail+'Сверх большего объёма двух периодов.'+cost+fee+source(refs),
        action:storage===null?'Запросите начисления склада за хранение SKU. Не пополняйте запас.':
          'Не закупайте. Сравните распродажу с хранением: для выхода за тот же срок скидка на весь излишек до '+rub(storage)+' при прочих равных.'})
      continue
    }
    const lot = candidate85(r,old)
    if (typeof lot==='string') { hold(lot,detail); continue }
    const timing = terms[shop.id]
    if (!timing || !valid(timing[0])) { hold('Укажите срок поставки в днях.',detail); continue }
    const stressed = lot.max+lot.stock
    const supply = supplier87({demand:stressed,days,stock:lot.stock,min:1,pack:1,
      production:0,transit:timing[0],cost:lot.cost,cash:lot.cost*BigInt(lot.max)})
    if (typeof supply==='string' || !supply.qty) {
      hold(typeof supply==='string'?supply:'Поставка не успевает. Проверьте более быстрый маршрут.',detail)
      continue
    }
    const due = date(Math.max(0,Number(cover)-timing[0]))
    if (!due) { hold('Проверьте даты и объём запаса.',detail); continue }
    buys.push({...meta,...lot,max:supply.qty,due,detail:detail+'Спрос −10%: '+stressed+' шт. С поставкой за '+
      timing[0]+' дн. допустимо до '+supply.qty+' шт. поштучно. '})
  }

  buys.sort((a,b)=>a.due.localeCompare(b.due)||a.store.localeCompare(b.store)||a.sku.localeCompare(b.sku))
  const qty = funds ? optimize85(buys,funds.available) : null
  let spent=0n
  for (const [i,b] of buys.entries()) {
    const n=qty?.[i]??0, cost=BigInt(n)*b.cost
    spent+=cost
    const refs=[...b.refs]
    let alternative=''
    const unique = (id:string)=>identities.get(JSON.stringify([id,b.match]))===1
    const donor=b.match && unique(b.store) && excess.find(e=>e.left && e.store!==b.store && e.match===b.match && unique(e.store))
    if (donor) {
      const move=Math.min(donor.left,n || b.max)
      donor.left-=move
      refs.push(...donor.refs)
      alternative='Вместо закупки проверьте перенос '+move+' шт. из '+donor.store+' ('+donor.sku+'): затраты ниже '+
        rub(BigInt(move)*b.cost)+' и поступление до исчерпания запаса. Тариф и доступность не подтверждены. Не совмещайте варианты. '
    }
    add(n?0:2,{store:b.store,sku:b.sku,group:'Разбор',amount:null,status:!qty?'hold':n?'model':'check',
      title:n?'К заказу '+n+' шт. · '+rub(cost):'Закупка отложена',
      detail:span+b.detail+(n?'Вклад при продаже партии '+rub(BigInt(n)*b.gain)+'. ':'')+source(refs),
      action:alternative+(n?'Если закупаете, оформите заказ до '+b.due+'. Сверьте минимальную партию и цену.':
        !funds?'Укажите бюджет и резервы.':!qty?'Сократите набор для точного расчёта.':'Не расходуйте резерв.')})
  }
  const result=cards.sort((a,b)=>a.priority-b.priority).map(x=>x.card)
  if (buys.length && funds && qty) result.unshift({status:'model',title:'План закупок после резервов',amount:null,
    detail:span+'Доступно '+rub(funds.available)+', закупки '+rub(spent)+', останется '+rub(funds.available-spent)+'.'+
      source(buys.flatMap(b=>b.refs)),action:'Только допущенные SKU. Перемещения не учтены до подтверждения маршрута.'})
  return result
}
