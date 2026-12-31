import type {Group85} from './plan85'
import type {Budget85} from './budget85'
import type {read86} from './terms86'
import type {Insight} from './types250'
import type {Econ82} from './economy82'
import {formatDriverMoney as rub,roundDriverDivision as round} from './money'
import {priceOption84} from './price84'

function days(period:string) {
  const [a,b,...extra] = period.split('/')
  const valid = (s:string) => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s
  return !extra.length && valid(a) && valid(b) && a<=b ? (Date.parse(b)-Date.parse(a))/86400000+1 : 0
}

function known(r:Econ82) {
  return !r.reason && r.refs.some(s=>s.trim()) && Number.isSafeInteger(r.profit) &&
    Number.isSafeInteger(r.sales) && r.sales!>0 && Number.isSafeInteger(r.qty) && r.qty!>0
}

function source(...items:Econ82[]) {
  const refs = [...new Set(items.flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

export function track89(groups:Group85[], _budget:Budget85|null, _terms:ReturnType<typeof read86>):Insight[] {
  const cards:{priority:number;card:Insight}[] = []
  const stores = new Set<string>(), repeated = new Set<string>()
  for (const {shop} of groups) {
    if (stores.has(shop.id)) repeated.add(shop.id)
    stores.add(shop.id)
  }
  for (const {shop,current,before,duplicate} of groups) {
    const store = shop.id
    if (!stores.delete(store)) continue
    const [previous,period] = shop.periods
    const scope = {store,group:'Разбор',amount:null}
    if (!store.trim() || repeated.has(store) || duplicate || !current.length ||
        new Set(current.map(r=>r.sku)).size !== current.length) {
      cards.push({priority:1,card:{...scope,status:'hold',title:'Цены не сопоставлены',
        detail:period+' · Нет однозначного набора товаров.'+source(...current),
        action:'Сверьте магазин и повторы SKU за каждый период.'}})
      continue
    }
    for (const r of current) {
      const sku = r.sku, old = before.get(sku)
      const base = {...scope,sku}
      const hold = (title:string,action:string) => cards.push({priority:1,card:{...base,
        title,status:'hold',detail:period+' · Недостаточно подтверждений.'+source(r),action}})
      if (!sku.trim() || r.period!==period || !days(period) || !known(r)) {
        hold('Расчёт цены отложен',r.reason || 'Сверьте продажи, количество, вклад и источник за период.')
        continue
      }
      const q = BigInt(r.qty!), sales = BigInt(r.sales!), profit = BigInt(r.profit!)
      const price = round(sales,q)
      if (!old || old.sku!==sku || old.period!==previous || !days(previous) ||
          previous.slice(-10)>=period.slice(0,10) || !known(old) ||
          old.pack!==r.pack || old.barcode!==r.barcode) {
        hold('Нет сравнения цен','Сверьте два непересекающихся периода, штрихкод, упаковку и вклад SKU.')
      } else {
        const a = BigInt(days(previous)), b = BigInt(days(period))
        const past = BigInt(old.profit!), units = BigInt(old.qty!), gross = BigInt(old.sales!)
        const diff = profit*a-past*b
        const winner = diff>0n ? period : diff<0n ? previous : 'Оба периода'
        const observation = (v:bigint,n:bigint,d:bigint,p:bigint) =>
          'цена '+rub(round(v,n))+', '+n+' шт. за '+d+' дн., вклад '+rub(round(p,d))+'/день'
        const limit = sales*units===gross*q ? 'Цена не менялась: чувствительность не измерить.' :
          'Две точки не доказывают влияние цены. Проверьте акции и дни наличия.'
        cards.push({priority:3,card:{...base,status:'fact',title:'Лучший вклад в день · '+winner,
          detail:previous+': '+observation(gross,units,a,past)+'. '+period+': '+observation(sales,q,b,profit)+'.'+source(old,r),
          action:limit+' Не переносите лучший результат на будущие продажи.'}})
      }
      if (r.commission===null || !Number.isSafeInteger(r.commission) || r.commission<0 || BigInt(r.commission)>=sales) {
        hold('Порог скидки не рассчитан','Сверьте комиссию SKU: нужна сумма от нуля до выручки, не включая её.')
        continue
      }
      const retained = sales-BigInt(r.commission)
      const costs = retained-profit
      if (costs<0n) {
        hold('Проверьте дополнительные начисления','Исключите разовые выплаты перед оценкой скидки.')
        continue
      }
      // Порог округляем вверх до копейки, допустимую скидку вниз до 0,01%.
      const den = q*retained
      const floor = (sales*costs+den-1n)/den
      const room = sales-floor*q
      const bp = room>0n ? room*10000n/sales : 0n
      const discount = String(bp/100n)+','+String(bp%100n).padStart(2,'0')+'%'
      const promo = round(95n*sales,100n*q)
      const canTest = promo*q<sales && promo*den>sales*costs && bp>=500n
      const stock = Number.isSafeInteger(r.stock) && r.stock! >= r.qty!
      const option = priceOption84(r)
      const action = !canTest ? 'Не запускайте скидку 5%: нет подтверждённого запаса вклада.' :
        !stock ? 'Перед акцией подтвердите остаток на весь объём продаж.' :
        'Можно проверить −5% по цене '+rub(promo)+' без доплат за акцию. Остановите при снижении вклада.'
      const stress = option ? ' Тест '+option.label+': при спаде объёма на 10% изменение вклада '+rub(option.stress,true)+'.' : ''
      cards.push({priority:profit<=0n ? 0 : 2,card:{...base,status:'model',title:'Цена и скидка · '+sku,
        detail:period+' · Средняя цена '+rub(price)+', порог безубыточности '+rub(floor)+
          (room<0n ? '. Даже без скидки цена ниже порога.' : '. Максимальная скидка без убытка: '+discount+'.')+
          ' При прежнем объёме, доле комиссии и прочих затратах.'+
          stress+source(r),action}})
    }
  }
  return cards.sort((a,b)=>a.priority-b.priority).map(x=>x.card)
}
