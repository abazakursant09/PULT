import { fingerprint469 } from './expenses469'
import { key239, pilot239 } from './pilot239'
import { pilot244 } from './pilot244'
import { profit82 } from './profit82'
import type { Group85 } from './plan85'

const period='2026-08-01/2026-08-31'
const row={sku:'A',period,qty:1,net:600,sales:700,ads:40,logistics:60,unit:200,cogs:200,
  extra:0,profit:400,reason:'',refs:['Отчёт']}
function group(a:number,b:number):Group85 {
  const current=[{...row,ads:a,logistics:100-a},{...row,sku:'B',ads:b,logistics:100-b}]
  return {shop:{id:'М',costScope:'test',market:'ozon',periods:['2026-07-01/2026-07-31',period],
    native81:current},current,before:new Map(),duplicate:false} as unknown as Group85
}
const original=group(40,40), corrected=group(41,39)
const key=key239(original.shop)
const values=['1,01','2','0']
const save=(g:Group85)=>JSON.stringify([...values,fingerprint469(g.shop)])
if(key!==key239(corrected.shop)) throw Error('Ключ периода должен сохраняться')
function verify(g:Group85,raw:string,confirmed:boolean) {
  const cards=profit82(g.current,g.shop.id)
  const sections=[cards,[],[],[],[],[{...cards[0],sku:undefined,amount:800n}]]
  for(const fn of [pilot239,pilot244]) {
    const result=fn(g,sections,{getItem:k=>k===key?raw:null})
    const [owner]=result
    if(confirmed) {
      if(owner.status!=='fact'||owner.amount!==499n) throw Error('Расходы вычитаются один раз')
    } else if(result.length!==1||owner.status!=='hold'||owner.amount!==null||!owner.action.includes('повторно'))
      throw Error('До повторного подтверждения нет прибыли и порогов')
  }
}
verify(original,JSON.stringify(values),false)
const saved=save(original)
verify(original,saved,true)
verify(corrected,saved,false)
verify(corrected,save(corrected),true)
original.current.reverse()
verify(original,saved,true)
