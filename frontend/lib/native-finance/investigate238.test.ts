import {digest} from './home236'
import type {ProfitSku,PulseShop} from './types'
const base={qty:10,sales:10000,refunds:0,delivery:500,fee:1000,ads:300,other:0,previous:0,current:0}
const item:ProfitSku={sku:'A01',unit:'шт',net:false,pair:[base,{...base,qty:12,delivery:740,fee:1200,ads:500}]}
const periods=['2026-01-01/2026-01-07','2026-01-08/2026-01-14']
const record={status:'open',label:'Недостача',sku:'A01',outstanding:70,refs:['Акт:3'],reason:'Недостача'}
for(const market of ['wildberries','ozon','yandex']){
 const shop:PulseShop={id:market,market,label:'Тест',count:2,revision:'1',lines:[],periods,suggestions:{},profitBasis:[item]}
 const values={[market]:[{item,ready:true,before:3200n,after:1560n,cost:500n}]}
 const run=(items:typeof record[])=>digest([{...shop,losses218:{items}} as PulseShop],values,null)
 const result=run([record])
 if(result.investigations.map(f=>f.amount).join()!=='70,240,200,200'||result.actions[0].amount!==70)throw Error('priority '+market)
 if(!result.investigations[1].detail.includes('1,40'))throw Error('unit component '+market)
 const duplicate=run([record,record])
 if(duplicate.investigations.some(f=>f.level==='confirmed')||!duplicate.investigations.some(f=>f.level==='signal'))throw Error('duplicate '+market)
 if(run([{...record,status:'closed'}]).investigations.some(f=>f.kind==='claims'))throw Error('stale claim')
 if(digest([shop],{},null).investigations.some(f=>f.kind==='adloss'))throw Error('unverified advertising')
}
