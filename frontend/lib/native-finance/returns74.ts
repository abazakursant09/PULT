import type {Insight} from './types250'
import type {PulseShop} from './types'
import {formatDriverMoney as rub} from './money'
import {limit74} from './limit74'

type Row = {sku:string;period:string;sold:number;returned:number;before:number;refund:number;
  reverse:number;restored:number;compensation:number;refs:string[];missing:string[]}

export function returns74(shops:PulseShop[]):Insight[] {
  return shops.flatMap(shop=>{
    const rows=(shop as PulseShop & {returns74?:Row[]}).returns74??[]
    return rows.map((r):Insight=>{
      const id={store:shop.id,sku:String(r.sku)}
      const fields=[r.sold,r.returned,r.before,r.refund,r.reverse,r.restored,r.compensation]
      if(!fields.every(Number.isSafeInteger)||r.returned<1||r.sold<r.returned||
          r.period!==shop.periods[1]||!r.refs?.length||r.missing?.length!==0||
          r.reverse<0||r.refund<0||r.restored<0||rows.filter(t=>t.sku===r.sku).length!==1)
        return {...id,status:'hold',amount:null,title:'Итог по возвратам не подтверждён',
          detail:r.missing?.join('; ')||'Недостаточно данных для сверки.',
          action:'Сверьте исходную продажу, количество, доставку и возврат товара в оборот.'}
      const [before,refund,reverse,restored,compensation]=fields.slice(2).map(n=>BigInt(n))
      const loss=refund+reverse-restored-compensation
      const net=before-loss
      const title=before>0n&&net<=0n?'Возвраты съели весь вклад':net<0n?'Партия в минусе':'Вклад после возвратов'
      const detail=[
        r.period+' · Продано: '+r.sold+' шт. Вернули: '+r.returned+' шт.',
        'До возвратов: '+rub(before)+'. Изменение: '+rub(-loss,true)+'. Осталось: '+rub(net)+'.',
        'Сторно продажи '+rub(-refund,true)+' · обратная доставка '+rub(-reverse,true)+'.',
        'Восстановлена себестоимость '+rub(restored,true)+' · компенсации со сторно '+rub(compensation,true)+'.',
        limit74(r.sold,r.returned,before,loss)
      ].join('\n')+' Источник: '+[...new Set(r.refs)].join('; ')
      const action=net<0n?'До нуля не хватает '+rub(-net)+'. Сверьте списания и компенсации по строкам возврата перед повторной поставкой.':
        reverse>0n?'Проверьте тариф обратной доставки и число платных операций по этому товару.':
        'Сверьте поступление товара на склад с количеством возвратов.'
      return {...id,title,detail,action,status:net<=0n?'check':'fact',amount:net}
    })
  })
}
