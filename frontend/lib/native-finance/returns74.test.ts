import {returns74} from './returns74'
import type {PulseShop} from './types'

const example={sku:'11',period:'2026-07-01/2026-07-31',sold:4,returned:2,before:10101,
  refund:18002,reverse:2101,restored:7000,compensation:3001,refs:['строка 2'],missing:[]}
function shop(id:string,rows:unknown[]){
  return {id,periods:['2026-06-01/2026-06-30',example.period],returns74:rows} as unknown as PulseShop
}
const result=returns74([shop('a',[example]),shop('b',[{...example,before:10102}])])
if(result.length!==2||result[0].amount!==-1n||result[1].amount!==0n||result[0].store!=='a')throw Error('Копейки и магазины')
for(const data of [{period:'2026-08'},{restored:null},{reverse:-1},{returned:5},{refs:[]},{missing:['продажа']},{refund:1.5}]){
  const [r]=returns74([shop('a',[{...example,...data}])])
  if(r.amount!==null||r.status!=='hold')throw Error('Неполная строка')
}
if(returns74([shop('a',[example,example])]).some(r=>r.amount!==null))throw Error('Дубль SKU')

