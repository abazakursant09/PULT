import {campaignContribution,type CampaignProof} from './campaign-contribution'
import type {PulseShop} from './types'
import type {Input67} from './input67'
import type {Insight} from './types250'

export function campaign67(shop:PulseShop,inputs:Input67[]):Insight[]{
  const costs:Record<string,string>=Object.create(null)
  for(const row of inputs){
    if(row.store!==shop.id||row.period!==shop.periods[1]||row.cost===null||row.net===null||row.missing.length)continue
    costs[row.sku]=String(row.cost/100n)+'.'+String(row.cost%100n).padStart(2,'0')
  }
  const list=((shop as PulseShop&{campaignContribution?:CampaignProof[]}).campaignContribution??[])
    .filter(c=>c.period===shop.periods[1])
  const ids=new Map<string,number>()
  for(const c of list)ids.set(c.id,(ids.get(c.id)??0)+1)
  return list.map(c=>{
    const result=c.id.trim()&&ids.get(c.id)===1&&c.refs.some(s=>s.trim())?campaignContribution(c,costs):null
    return {store:shop.id,title:'Кампания '+c.id,amount:result?.cents??null,status:result?'fact':'hold',
      detail:result?result.label+' по связанным выкупам. Вклад уже учитывает рекламу и себестоимость. Не прибавляйте к итогу SKU. Источник: '+c.refs.join('; '):
        'Нет однозначной связи с выкупами, затратами или себестоимостью.',
      action:!result?'Сверьте идентификатор кампании, выкупы и расходы по каждому товару.':
        result.cents<0n?'Приостановите расширение бюджета. Проверьте убыточные заказы и возвраты.':
        result.cents===0n?'Не увеличивайте бюджет. Проверьте ставки и стоимость выкупа.':
        'Перед расширением сравните результат с периодом без рекламы. Связанные выкупы не доказывают прирост продаж.'}
  })
}
