import type {Group85} from './plan85'
import type {Budget85} from './budget85'
import type {read86} from './terms86'
import type {Insight} from './types250'
import type {Econ82} from './economy82'
import {formatDriverMoney as rub,roundDriverDivision as round} from './money'
import {price84,priceOption84} from './price84'

function days(period:string) {
  const [a,b,...tail] = period.split('/')
  const valid = (s:string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s
  return !tail.length && valid(a) && valid(b) && a<=b ? (Date.parse(b)-Date.parse(a))/86400000+1 : 0
}

function proven(r:Econ82) {
  return !r.reason && r.refs.some(ref=>ref.trim()) && Number.isSafeInteger(r.profit) &&
    Number.isSafeInteger(r.sales) && r.sales!>0 && Number.isSafeInteger(r.qty) && r.qty!>0
}

function rate(r:Econ82) {
  const bp = round(BigInt(r.commission!)*10000n,BigInt(r.sales!))
  return String(bp/100n)+','+String(bp%100n).padStart(2,'0')+'%'
}

export function track119(groups:Group85[], _budget:Budget85|null, _terms:ReturnType<typeof read86>,
                         first:Insight[][]):Insight[] {
  const cards:{rank:number;card:Insight}[] = []
  const risks = new Set<string>()
  for (const section of first) for (const card of section) {
    if (card.store && card.sku && card.status==='check')
      risks.add(JSON.stringify([card.store,card.sku]))
  }
  const stores = new Set<string>(), repeated = new Set<string>()
  for (const {shop} of groups) {
    if (stores.has(shop.id)) repeated.add(shop.id)
    stores.add(shop.id)
  }
  for (const {shop,current,before,duplicate} of groups) {
    const store = shop.id
    if (!stores.delete(store)) continue
    const [prior,period] = shop.periods
    const base = {store,group:'Разбор',amount:null}
    const add = (rank:number,card:Insight) => cards.push({rank,card})
    if (!store.trim() || repeated.has(store) || duplicate || !current.length ||
        new Set(current.map(r=>r.sku)).size !== current.length) {
      add(1,{...base,status:'hold',title:'Сверьте карточки для теста цены',
        detail:period+' · Нет однозначной выборки.',action:'Проверьте магазин и повторы SKU за оба периода.'})
      continue
    }
    for (const now of current) {
      const sku = now.sku, old = before.get(sku)
      const scope = {...base,sku}
      const refs = [...new Set([...(old?.refs??[]),...now.refs].map(s=>s.trim()).filter(Boolean))]
      const source = refs.length ? ' Источник: '+refs.join('; ') : ''
      const hold = (action:string) => add(1,{...scope,status:'hold',title:'Тест цены отложен',
        detail:period+' · '+sku+'.'+source,action})
      if (!sku.trim() || !old || old.sku!==sku || old.period!==prior || now.period!==period ||
          !days(prior) || !days(period) || prior.slice(-10)>=period.slice(0,10) ||
          old.pack!==now.pack || old.barcode!==now.barcode) {
        hold('Сверьте два непересекающихся периода одного SKU, упаковку и штрихкод.')
        continue
      }
      if (!proven(old) || !proven(now)) {
        hold(now.reason || old.reason || 'Подтвердите продажи, количество, вклад и строки XLSX за оба периода.')
        continue
      }
      const a = BigInt(days(prior)), b = BigInt(days(period))
      const q = BigInt(now.qty!), gross = BigInt(now.sales!), p = BigInt(now.profit!)
      const previous = BigInt(old.profit!), oldQty = BigInt(old.qty!), oldGross = BigInt(old.sales!)
      const change = p*a-previous*b
      const changed = gross*oldQty !== oldGross*q
      const worse = changed && change<0n
      add(worse ? 0 : 4,{...scope,status:'fact',title:changed ? 'Цена и вклад в день' : 'Средняя цена не изменилась',
        detail:prior+' → '+period+' · Цена '+rub(round(oldGross,oldQty))+' → '+rub(round(gross,q))+
          '. Вклад в день '+rub(round(previous,a))+' → '+rub(round(p,b))+
          ' ('+rub(round(change,a*b),true)+'). Связь с ценой не доказана.'+source,
        action:worse ? 'Приостановите расширение теста. Сверьте наличие, акции и расходы до возврата прежней цены.' :
          'Сравните дни наличия и условия акций, прежде чем менять цену.'})
      if ([old,now].some(r=>!Number.isSafeInteger(r.commission) || r.commission!<0 || r.commission!>=r.sales!)) {
        hold('Сверьте комиссию и выручку за оба периода. Не подставляйте нулевую ставку.')
        continue
      }
      const [model] = price84([old,now],store)
      if (model.status!=='model') { hold(model.action); continue }
      // Worst contribution over both observed fee shares and both volume scenarios.
      const option = priceOption84(now)
      const fee = BigInt(now.commission!), unit = BigInt(now.unit!)
      const low = q*9n/10n
      const stressed = (percent:bigint) => {
        const price = round(gross*percent,100n*q)
        const effects = [q,low].flatMap(n=>[old,now].map(r=>{
          const revenue = percent===100n ? round(gross*n,q) : price*n
          return revenue-gross+fee-round(revenue*BigInt(r.commission!),BigInt(r.sales!))+unit*(q-n)
        }))
        return effects.reduce((x,y)=>x<y?x:y)
      }
      const down = stressed(95n), same = stressed(100n), up = stressed(105n)
      const risk = risks.has(JSON.stringify([store,sku]))
      const test = option && up>0n && up>same && p+up>0n && !risk && !worse
      const strategy = worse ? 'Сначала разберите снижение вклада в день.' :
        risk ? 'Сначала закройте проверку по этому SKU.' :
        test ? 'Проверьте +5% на части продаж.' :
        p<=0n ? 'Пересмотрите затраты до изменения цены.' : 'Сохраните цену: устойчивый прирост не подтверждён.'
      add(worse || p<=0n || risk ? 2 : 3,{...scope,status:'model',title:'Стратегия цены · '+sku,
        detail:model.detail.split(' Источник: ')[0]+' Минимум изменения при долях комиссии '+rate(old)+' и '+rate(now)+
          ': −5% '+rub(down,true)+', без изменения '+rub(same,true)+', +5% '+rub(up,true)+
          '. Сверьте скидку продавца и компенсацию площадки: доплата не заложена.'+source,
        action:strategy+' Откатите тест, если за сопоставимый период вклад в день ниже '+rub(round(p,b))+'.'})
    }
  }
  return cards.sort((a,b)=>a.rank-b.rank).map(x=>x.card)
}
