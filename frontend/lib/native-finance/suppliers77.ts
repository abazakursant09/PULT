export type Supply77={sku:string;period:string;lot:string;supplier:string;price:number;units:number;short:number;defects:number;freight:number;credit:number;delay:number;returns:number;loss:number;budget:number;need:number;net:number;target:number;capacity:number;refs:string[]}
import type { PulseShop } from './types'
import type { Insight } from './types250'
import {rank77} from './rank77'
import {landed77} from './landed77'
import {compare77} from './compare77'
import {bargain77} from './bargain77'
import {order77} from './order77'

export function suppliers77(shops:(PulseShop & {suppliers77?:Supply77[]})[]){
  const sections=['Документы поставки','Рейтинг поставщиков','Цена годной единицы','Сравнение поставщиков','Условия переговоров','Следующая закупка'].map(name=>({name,rows:[] as Insight[]}))
  for(const shop of shops){
    const rows=shop.suppliers77?.filter(r=>r.period===shop.periods[1])??[]
    if(!rows.length){
      for(const s of sections)s.rows.push({store:shop.id,status:'hold',amount:null,title:'Поставки не сверены',detail:'Для этого периода нет комплекта по партиям.',action:'Проверьте накладную, акт приёмки, данные качества и условия следующей закупки.'})
      continue
    }
    for(const r of rows)sections[0].rows.push({store:shop.id,sku:r.sku,status:'fact',title:r.supplier+' · '+r.lot,
      amount:BigInt(r.units)*BigInt(r.price),detail:r.period+' · По накладной '+r.units+' шт. Недостача: '+r.short+', брак при приёмке: '+r.defects+'. Годных: '+(r.units-r.short-r.defects)+' шт. Сумма в списке — стоимость по накладной до доставки. Источник: '+r.refs.join('; '),
      action:r.short+r.defects?'Сверьте акт расхождений с суммой возмещения поставщика.':'Сопоставьте фактическую цену с другими поставками.'})
    ;[rank77,landed77,compare77,bargain77,order77].forEach((fn,i)=>sections[i+1].rows.push(...fn(rows,shop.id)))
  }
  return sections
}
