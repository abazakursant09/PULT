import type {Live} from './types229'
import {validate,type Record228} from './ledger228'
import {claims} from './claims229'
import {dates} from './dates229'
import {funds} from './funds229'
import {rating} from './rating229'
import {cover} from './cover229'
import {validateDocs,type Receipt} from './audit230'

export function localDay(){
  const d=new Date()
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function active(r:Record228):r is Live{return 'paid' in r}
export function control(history:Record228[],budget:number,today=localDay()){
  validate(history)
  const rows=history.filter(active)
  for(const r of rows){
    if(r.date>today||r.closed && (r.closed>today||r.closed<r.date)||r.due && r.due<r.date)
      throw new Error('Проверьте даты заказа, обещанной поставки и закрытия.')
    claims(r)
  }
  validateDocs(rows)
  const covered=cover(rows)
  for(const row of rows as Receipt[]){
    row.order.lines.forEach((l,i)=>{
      const n=row.recovery?.replaced[i]??0
      if(!n)return
      const product=covered.find(c=>c.product===l.product&&c.unit===l.unit)
      if(!product||!Number.isSafeInteger(product.accepted+n))throw Error('Проверьте количество замен.')
      product.accepted+=n
    })
  }
  return {rows,balance:funds(rows,budget),schedule:dates(rows,today),scores:rating(rows),covered}
}
