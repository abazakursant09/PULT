import type {PulseShop} from './types'
import type {Action236,Row236} from './types236'
import type {Finding} from './types238'
import {shipping} from './shipping238'
import {fees} from './fees238'
import {adloss} from './adloss238'
import {back} from './back238'
import {claims} from './claims238'
import {prioritize} from './prioritize238'

const labels={confirmed:'Не возмещено',change:'Изменение',signal:'Проверить'}
const names:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
export function investigate(shop:PulseShop,rows:Row236[],comparable:boolean):Finding[]{
  const skus=new Set<string>()
  const clean=comparable&&!shop.partial&&shop.profitBasis?.every(item=>{
    if(!item.sku.trim()||item.direct||skus.has(item.sku))return false
    skus.add(item.sku)
    return true
  })
  const source=clean?shop:{...shop,profitBasis:null,lines:comparable&&!shop.profitBasis?.length?shop.lines:[]}
  const evidence=[...claims(source,rows),...back(source,rows)]
  if(comparable)evidence.push(...shipping(source,rows),...fees(source,rows),...adloss(source,clean?rows:[]))
  return prioritize(evidence).map(f=>({...f,title:(names[shop.market]??shop.market)+' · '+shop.label+' · '+f.title}))
}

export function investigationQueue(list:Finding[]):Action236[]{
  return prioritize(list).map(f=>({
    id:f.id,title:labels[f.level]+' · '+f.title,detail:f.detail,
    amount:f.amount||null,tab:f.tab,priority:{confirmed:1.9,change:1.6,signal:1.3}[f.level]
  }))
}
