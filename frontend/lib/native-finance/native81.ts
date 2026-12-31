export type Row81={sku:string;period:string;barcode:string|null;pack:number|null;name:string|null;qty:number|null;sales:number|null;net:number|null;ads:number|null;logistics:number|null;refunds:number|null;stock:number|null;refs:string[];missing:string[]}
import type {PulseShop} from './types'
import type {Insight} from './types250'
import {formatDriverMoney as rub} from './money'
import {signals81} from './signals81'
import {effects81} from './effects81'
import {scale81} from './scale81'

function amount(value:number|null){
  return value==null?'нет суммы':rub(BigInt(value))
}
export function native81(shops:(PulseShop & {native81?:Row81[]})[]){
  const sections=['Реквизиты товара','Динамика по SKU','Что поменялось','Изменение начислений','Охват ассортимента','Что подтверждено'].map(name=>({name,rows:[] as Insight[]}))
  for(const shop of shops){
    if(!shop.native81)continue
    const store=shop.id
    const rows=shop.native81.filter(r=>shop.periods.includes(r.period))
    const histories=new Map<string,Row81[]>()
    for(const r of shop.native81){
      if(!histories.has(r.sku))histories.set(r.sku,[])
      histories.get(r.sku)!.push(r)
    }
    const gap:Insight={store,status:'hold',title:'Нет подтверждённых строк',amount:null,
      detail:'Для сравнения нужны связанные операции по одному SKU за два периода.',
      action:'Проверьте даты, идентификаторы и детализацию по товарам.'}
    for(const sku of new Set(rows.map(r=>r.sku))){
      const history=histories.get(sku)!.slice().sort((a,b)=>a.period.localeCompare(b.period))
      const r=history.at(-1)!
      const ctx={store,sku,group:'Разбор'}
      const source=' Источник: '+r.refs.join('; ')
      const lacking=[!r.barcode?'штрихкод':'',!r.pack?'количество единиц в упаковке':''].filter(Boolean)
      sections[0].rows.push({...ctx,title:r.name||'Реквизиты из отчёта',status:lacking.length?'check':'fact',amount:null,
        detail:'Артикул: '+sku+'. Штрихкод: '+(r.barcode||'не указан')+'. В упаковке: '+(r.pack??'нет данных')+'.'+source,
        action:lacking.length?'Для связи между площадками проверьте: '+lacking.join(', ')+'.':'Сверьте упаковку перед объединением карточек.'})
      sections[1].rows.push({...ctx,title:'Периодов в истории: '+history.length,status:r.net==null?'hold':'fact',
        amount:r.net==null?null:BigInt(r.net),
        detail:history.slice(-6).map(x=>x.period+' · начислено '+amount(x.net)+' · продано '+(x.qty??'—')+' · остаток '+(x.stock??'—')+' · возвраты '+amount(x.refunds)).join('\n')+
          ' Источник: '+history.slice(-6).flatMap(x=>x.refs).join('; '),
        action:'Показаны последние шесть периодов или меньше. Прочерк означает отсутствие данных.'})
      const absent=[r.ads==null?'реклама':'',r.logistics==null?'логистика':'',r.stock==null?'остатки':'',r.refunds==null?'возвраты':'',...r.missing].filter(Boolean)
      sections[5].rows.push({...ctx,status:r.net==null?'hold':'check',amount:null,title:'Границы расчёта',
        detail:r.period+' · Начисления: '+amount(r.net)+'. '+(absent.length?'Не подтверждены: '+[...new Set(absent)].join(', ')+'. ':'')+
          'Изменение начислений не подтверждает выполнение рекомендации.'+source,
        action:'Для проверки перемещения нужны исходный и конечный склады, количество и идентификатор операции.'})
    }
    const changes=signals81(rows,store)
    sections[2].rows.push(...changes)
    if(rows.length&&!changes.length)sections[2].rows.push({store,status:'fact',amount:null,
      title:'Цена и реклама без изменений',
      detail:'По сопоставленным товарам средняя цена продажи и расходы на рекламу не изменились. Источник: '+rows.flatMap(r=>r.refs).join('; '),
      action:'Откройте «Изменение начислений», чтобы сравнить логистику и возвраты.'})
    sections[3].rows.push(...effects81(rows,store))
    sections[4].rows.push(...scale81(rows,store))
    for(const s of sections)if(!s.rows.some(x=>x.store===store))s.rows.push({...gap})
  }
  return sections
}
