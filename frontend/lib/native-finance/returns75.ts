import type {Insight} from './types250'
import type {PulseShop} from './types'
import {reasons75} from './reasons75'
import {prevent75} from './prevent75'
import {check75} from './check75'

export type Return75={sku:string;period:string;key:string;reason:string|null;refund:number|null;
  reverse:number|null;compensation:number|null;refs:string[];missing:string[]}
type Shop=PulseShop & {returns75?:{rows:Return75[];issue?:string}|null}

export function prevention75(shops:Shop[]){
  const sections=['Причины возвратов','Что изменить','Эффект по возвратам'].map(name=>({name,rows:[] as Insight[]}))
  for(const s of shops){
    const input=s.returns75
    if(!input)continue
    const [a,b]=s.periods
    const previous=input.rows.filter(row=>row.period===a)
    const current=input.rows.filter(row=>row.period===b)
    const waiting=(title:string,detail:string,action:string):Insight=>({store:s.id,title,detail,action,status:'hold',amount:null})
    const gap=waiting('Не хватает связанных операций',input.issue||'За '+b+' не найдено связанных возвратов. Это не подтверждает отсутствие расходов.',
      'Проверьте период и детализацию по заказам и SKU. Для причины нужен отчёт с причиной возврата.')
    const parts=input.issue?[[],[],[]]:[reasons75(current,s.id),prevent75(current,s.id),check75(previous,current,s.id)]
    for(const row of parts[2]){
      const refs=[...new Set(input.rows.filter(r=>r.sku===row.sku).flatMap(r=>r.refs))]
      if(refs.length)row.detail+=' Источник: '+refs.join('; ')
    }
    parts.forEach((rows,i)=>sections[i].rows.push(...(rows.length?rows:[i===2&&!input.issue?
      waiting('Сравнение пока недоступно','Нужны возвраты одного товара в двух сопоставимых периодах.',
        'Загрузите отчёты за соседние периоды с одинаковым набором расходов.'):gap])))
  }
  return sections
}
