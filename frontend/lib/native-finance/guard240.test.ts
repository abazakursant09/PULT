import {guard,save240,load240} from './guard240'
import {follow} from './follow240'
import {digest} from './home236'
import {restore} from './restore239'
import type {PulseShop,ProfitSku} from './types'

const p={qty:10,sales:100000,fee:10000,delivery:7000,ads:3000,other:0,refunds:0,previous:0,current:0}
const q={...p,delivery:12000,ads:6000}
const sku:ProfitSku={sku:'A',unit:'комплект',net:false,pair:[p,q]}
const periods=['2026-02-01/2026-02-07','2026-02-08/2026-02-14','2026-02-15/2026-02-21']
for(const market of ['wildberries','ozon','yandex']){
  const shop:PulseShop={id:'store',market,label:'Тест',costScope:market,count:2,revision:'1',lines:[],periods:periods.slice(0,2),suggestions:{},profitBasis:[sku]}
  const row={item:sku,after:22000n,before:30000n,cost:5000n,ready:true}
  const values={store:[row]}
  const d=digest([shop],values,null)
  const plan=restore(d.reports,values,d.investigations).plans[0]
  const {preferred,list}=guard(shop,row,plan.ordered)
  if(preferred?.model.kind!=='price'||preferred.low!==4401n||preferred.lost!==2||preferred.threshold!==8)throw Error(market)
  if(list.find(s=>s.model.kind==='ads')?.low!==200n||list.find(s=>s.model.kind==='freight')?.low!==1700n)throw Error('risk')
  const saved=load240(JSON.stringify(save240(shop,row,preferred)))!
  if(!follow(shop,row,saved)?.includes('тот же период'))throw Error('repeat')
  const item:ProfitSku={...sku,pair:[q,{...q,qty:7,sales:76223,fee:7622,delivery:8400}]}
  const next={...shop,profitBasis:[item],periods:periods.slice(1)}
  const r={...row,item,before:22000n,after:19201n}
  if(!follow(next,r,saved)?.includes('27,99')||follow({...next,market:'foreign'},r,saved)!==null)throw Error('fact')
}
