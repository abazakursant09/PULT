import type {Econ82} from './economy82'
import type {Insight} from './types250'
import {priceOption84} from './price84'
import {adsOption84} from './ads84'
import {buyOption84} from './buy84'
import {choose84,compare84,type Option84} from './options84'
import {formatDriverMoney as rub} from './money'

type Ranked = Insight & {option84?:Option84;period84?:string}
export function sort84(rows:Ranked[]){
  rows.sort((a,b)=>{
    const tie=()=>String(a.store).localeCompare(String(b.store))||String(a.sku).localeCompare(String(b.sku))
    if(!a.option84||!b.option84)return a.option84?-1:b.option84?1:tie()
    return String(b.period84).localeCompare(String(a.period84))||compare84(a.option84,b.option84)||tie()
  })
}
export function rank84(r:Econ82,prior:Econ82|undefined,store:string):Ranked{
  const base={store,sku:r.sku,period84:r.period}
  const refs=[...new Set([...(prior?.refs??[]),...r.refs])]
  const source=refs.length?' Источник: '+refs.join('; '):''
  const hold=(action:string):Ranked=>({...base,status:'hold',title:'Пока без рекомендации',
    amount:null,detail:r.period+' · Нет подтверждённой базы для сравнения.'+source,action})
  if(!store||!r.sku||!r.refs.length||r.reason||r.profit==null)return hold(r.reason||'Сверьте начисления и расходы по SKU.')
  if(prior&&(prior.pack!==r.pack||prior.barcode!==r.barcode))return hold('Сверьте упаковку и штрихкод за оба периода.')
  // A price change cannot deliver the historical volume without enough units.
  const price=r.stock!=null&&r.qty!=null&&r.stock>=r.qty?priceOption84(r):null
  const purchase=buyOption84(r,prior)
  const options=choose84([price,purchase,adsOption84(r)])
  const [best,other]=options
  if(!best)return hold(r.profit<=0?'Сначала проверьте порог безубыточности и условия закупки.':
    r.stock==null?'Загрузите остатки по SKU на конец периода. Без них нельзя проверить доступный объём.':
    'Нет устойчивого прироста по доступным вариантам. Сверьте объём выкупов, комиссию и спрос.')
  return {...base,option84:best,title:best.label,status:'model',amount:best.stress,
    detail:r.period+' · Вклад за период: '+rub(BigInt(r.profit))+'.'+
      (best===purchase?'\nСравнение с продажей только имеющегося остатка. При снижении спроса на 10% часть закупки останется на складе.':'')+
      '\nВозможный прирост: '+rub(best.effect,true)+'. Осторожная оценка: '+rub(best.stress,true)+'.'+
      '\nДополнительные вложения: '+rub(best.capital)+'.'+
      (other?' Альтернатива: '+other.label+' — '+rub(other.stress,true)+' при вложении '+rub(other.capital)+'.':'')+
      '\nСравниваем только доступные сценарии. Проверяйте по одному изменению.'+source,
    action:best.action}
}
