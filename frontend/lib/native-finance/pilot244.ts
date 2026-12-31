import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { key239, pilot239 } from './pilot239'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

export function pilot244(g:Group85,sections:Insight[][],disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current} = g
  const period = shop.periods[1]
  // Один снимок ввода владельца. Состав расходов и сверка с разделами 0 и 5 — в pilot239.
  const [owner] = pilot239(g,sections,disk && {
    getItem:key => key===key239(shop) ? disk.getItem(key) : null,
  })
  if (owner.status!=='fact' || owner.amount===null) return [owner]
  const profit = owner.amount
  let net = 0n, goods = 0n, extra = 0n, sales = 0n
  const raw = new Map(shop.native81?.filter(r=>r.period===period).map(r=>[r.sku,r.sales]))
  const gaps:string[] = []
  for (const r of current) {
    net += BigInt(r.net!)
    goods += BigInt(r.cogs!)
    extra += BigInt(r.extra!)
    if (r.sales===null || !Number.isSafeInteger(r.sales) || r.sales<0 ||
        (raw.has(r.sku) && raw.get(r.sku)!==r.sales)) gaps.push(r.sku)
    else sales += BigInt(r.sales)
  }
  const contribution = net-goods-extra
  const expenses = contribution-profit
  const refs = [...new Set(current.flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
  const source = ' Источник: '+refs.join('; ')
  const scope = {store:shop.id,group:'Разбор',amount:null}
  const result:Insight[] = [{...owner,title:'Из чего сложилась прибыль',
    detail:'Начисления '+rub(net)+' − себестоимость '+rub(goods)+' − расходы по SKU '+rub(extra)+
      ' = '+rub(contribution)+'. '+owner.detail}]
  result.push({...scope,title:'Вклад для безубыточности',status:'fact',
    detail:period+' · Для покрытия налога, постоянных и прочих расходов нужен вклад '+rub(expenses)+
      '. '+(profit<0n ? 'Не хватает '+rub(-profit) : profit>0n ? 'Запас '+rub(profit) : 'Ровно на пороге')+'.'+source,
    action:profit<0n ? 'Проверьте убыточные SKU и общие расходы до расширения продаж.' :
      'Сверьте общие расходы с документами. Не вычитайте их повторно.'})
  if (gaps.length || !sales) {
    result.push({...scope,status:'hold',title:'Порог оборота и чувствительность не рассчитаны',
      detail:period+' · '+(gaps.length ? 'Не сверены продажи: '+gaps.join(', ') : 'Валовые продажи равны нулю')+'.'+source,
      action:'Сверьте валовые продажи всех SKU. Начисления не заменяют оборот.'})
    return result
  }
  const premise = 'При прежней доле вклада и неизменных суммах налога и общих расходов.'
  if (contribution>0n) {
    const threshold = (sales*expenses+contribution-1n)/contribution
    result.push({...scope,status:'model',title:'Порог продаж',
      detail:period+' · Оборот '+rub(sales)+'. Для безубыточности нужно '+rub(threshold)+
        (threshold>sales ? ', добавить '+rub(threshold-sales) : ', запас '+rub(sales-threshold))+'. '+premise+source,
      action:'Проверьте, сохранятся ли ассортимент, цены, ставки и суммы расходов при таком обороте.'})
  } else result.push({...scope,status:'hold',title:'Рост оборота не даёт положительного вклада',
    detail:period+' · Вклад '+rub(contribution)+' при продажах '+rub(sales)+'.'+source,
    action:'Сначала проверьте цены и расходы на единицу. Порог роста продаж не рассчитан.'})
  const scenario = (percent:bigint) => rub(round(contribution*percent,100n)-expenses)
  result.push({...scope,status:'model',title:'Как прибыль зависит от продаж',
    detail:period+' · Прибыль при −10% оборота: '+scenario(90n)+'; при +10%: '+scenario(110n)+
      '. На каждые дополнительные 100 ₽ продаж: '+rub(round(contribution*10000n,sales),true)+'. '+premise+source,
    action:'Сравните сценарии отдельно. Уточните расходы и налог при изменении продаж.'})
  return result
}
