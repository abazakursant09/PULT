import type { Group85 } from './plan85'
import type { Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import type { Quality76 } from './quality76'
import { routes256 } from './routes256'
import { cost76 } from './cost76'
import { normalize } from './normalize237'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

type Route = {sku:string;period:string;order:string;warehouse:string;region:string;qty:number;delivery:number;ref:string}
const valid = (n:unknown):n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const text = (s:string) => !!s?.trim()
function source(values:string[]) {
  const refs = [...new Set(values.filter(text).map(s=>s.trim()))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}
function duplicate(values:string[]) {
  const seen = new Set<string>(), repeated = new Set<string>()
  for (const v of values) {
    if (seen.has(v)) repeated.add(v)
    seen.add(v)
  }
  return repeated
}

// Бюджет закупки и сроки выплат не заменяют тарифы перевозчика.
export function track104(groups:Group85[],_budget:Budget85|null,_terms:ReturnType<typeof read86>):Insight[] {
  const out:Insight[] = []
  const stores = duplicate(groups.map(g=>g.shop.id))
  for (const {shop,current,before,duplicate:blocked} of groups) {
    const scope = {store:shop.id,group:'Логистика и возвраты'}
    const [past,period] = shop.periods
    const hold = (title:string,action:string,sku?:string,refs:string[]=[]) => {
      out.push({...scope,sku,title,status:'hold',amount:null,detail:(period || 'Период не указан')+source(refs),action})
    }
    if (blocked || stores.has(shop.id) || !text(shop.id) || !period || duplicate(current.map(r=>r.sku)).size ||
        current.some(r=>r.period!==period || !text(r.sku))) {
      if (!out.some(r=>r.store===shop.id)) hold('Сверьте состав выгрузки','Проверьте магазин, период и повторы SKU.')
      continue
    }
    let comparable = true
    try { normalize([past,period],[]) } catch { comparable = false }
    const data = shop as typeof shop & {routes256?:Route[];quality76?:Quality76[]}
    const routes = data.routes256 ?? [], returns = data.quality76 ?? []
    const orders = duplicate(routes.map(r=>JSON.stringify([r.sku,r.order])))
    const keys = duplicate(returns.map(r=>r.key))
    const lanes = new Map<string,Route[]>()
    const cases = new Map<string,Quality76[]>()
    for (const r of routes) if (r.period===period) {
      const group = lanes.get(r.sku) ?? []
      group.push(r)
      lanes.set(r.sku,group)
    }
    for (const r of returns) if (r.period===period) {
      const group = cases.get(r.sku) ?? []
      group.push(r)
      cases.set(r.sku,group)
    }
    if (!current.length) hold('Нет строк SKU','Добавьте продажи и расходы по товарам за текущий период.')
    for (const r of current) {
      const {sku} = r, a = before.get(sku)
      const base = {...scope,sku}
      const pair = comparable && a && a.sku===sku && a.period===past && a.pack===r.pack &&
        a.barcode===r.barcode && a.refs.some(text) && r.refs.some(text) ? a : null
      if (pair && valid(pair.qty) && pair.qty && valid(r.qty) && r.qty &&
          valid(pair.logistics) && valid(r.logistics)) {
        const prior = BigInt(pair.logistics), cost = BigInt(r.logistics)
        const scaled = round(prior*BigInt(r.qty),BigInt(pair.qty))
        out.push({...base,title:'Логистика: объём и расход на штуку',status:'fact',amount:cost-prior,
          detail:past+' → '+period+'. Изменение: '+rub(cost-prior,true)+'. Объём: '+rub(scaled-prior,true)+
            ', средняя стоимость: '+rub(cost-scaled,true)+'.'+source([...pair.refs,...r.refs]),
          action:'Сверьте габариты и состав маршрутов. Изменение среднего расхода не доказывает смену тарифа.'})
      } else hold('Не разделены объём и стоимость','Сверьте упаковку, продажи в штуках и доставку за два сопоставимых периода.',sku,r.refs)

      if (pair && !pair.reason && !r.reason && pair.profit!=null && r.profit!=null &&
          Number.isSafeInteger(pair.profit) && Number.isSafeInteger(r.profit) && pair.profit<0 && r.profit<0)
        out.push({...base,title:'Отрицательный вклад два периода',status:'check',amount:null,
          detail:past+' → '+period+': '+rub(BigInt(pair.profit))+' → '+rub(BigInt(r.profit))+'.'+source([...pair.refs,...r.refs]),
          action:'Сверьте расходы до пополнения. Причина убытка не установлена.'})

      const items = cases.get(sku) ?? []
      if (!items.length || items.some(x=>!text(x.key) || keys.has(x.key) || !x.refs.some(text) ||
          !valid(x.sold) || !x.sold || ![x.reverse,x.damage,x.markdown,x.reimbursed].every(valid))) {
        hold('Полная стоимость возвратов не подтверждена','Сверьте уникальные возвраты, обратную доставку, ущерб, уценку и возмещения по актам.',sku,items.flatMap(x=>x.refs))
      } else {
        const [total] = cost76(items,shop.id)
        out.push({...total,...base})
        const lots = new Map<string,Quality76[]>()
        for (const x of items) {
          if (!text(x.supplier) || !text(x.lot)) continue
          const id = JSON.stringify([x.supplier,x.lot])
          const lot = lots.get(id) ?? []
          lot.push(x)
          lots.set(id,lot)
        }
        if (items.some(x=>!text(x.supplier) || !text(x.lot)))
          hold('Повторы по партии не проверены','Свяжите возвраты с поставщиком и номером партии.',sku,items.flatMap(x=>x.refs))
        for (const lot of lots.values()) {
          if (lot.length>lot[0].sold || lot.some(x=>x.sold!==lot[0].sold)) {
            hold('Партия '+lot[0].lot+' не сверена','Сверьте продажи партии и число возвратов.',sku,lot.flatMap(x=>x.refs))
            continue
          }
          const losses = lot.filter(x=>BigInt(x.reverse!)+BigInt(x.damage)+BigInt(x.markdown)>BigInt(x.reimbursed))
          if (losses.length < 2) continue
          out.push({...base,title:'Повторные потери · партия '+lot[0].lot,status:'check',amount:null,
            detail:period+' · '+lot[0].supplier+'. Возвратов с непокрытыми расходами: '+losses.length+
              '. Уже в стоимости возвратов.'+source(losses.flatMap(x=>x.refs)),
            action:'Сопоставьте причины по актам и проверьте партию. Ответственность поставщика не установлена.'})
        }
      }
      const shipments = lanes.get(sku) ?? []
      const refs = shipments.map(x=>x.ref)
      if (!shipments.length || shipments.some(x=>orders.has(JSON.stringify([sku,x.order])) ||
          ![x.order,x.region,x.warehouse,x.ref].every(text) || !valid(x.qty) || !x.qty || !valid(x.delivery))) {
        hold('Склады не сопоставлены','Нужны уникальные заказы, регион, склад, количество и стоимость доставки.',sku,refs)
        continue
      }
      const regions = new Map<string,Route[]>()
      for (const x of shipments) {
        const region = regions.get(x.region) ?? []
        region.push(x)
        regions.set(x.region,region)
      }
      for (const region of regions.values()) {
        const scoped = {...shop,routes256:region}
        const options = routes256({shops:[scoped],entries:[],snapshot:null,goal:null})
        for (const option of options) {
          const missing = option.status==='fact' || option.status==='hold'
          out.push({...option,...base,status:missing?'hold':option.status,
            title:(missing?'Сравнение складов · ':'Маршрут · ')+option.title,
            detail:period+' · '+option.detail+source(region.map(x=>x.ref))})
        }
      }
    }
  }
  const tier = {check:0,fact:1,model:2,hold:3}
  return out.sort((a,b)=>tier[a.status]-tier[b.status] ||
    ((a.amount??0n)===(b.amount??0n)?0:(a.amount??0n)>(b.amount??0n)?-1:1))
}
