import {digest} from './home236'
import {restore} from './restore239'
import type {PulseShop,ProfitSku} from './types'

const base={qty:10,sales:100000,fee:10000,delivery:7000,ads:3000,other:0,refunds:0,previous:0,current:0}
const item:ProfitSku={sku:'A239',unit:'шт',net:false,pair:[base,{...base,delivery:12000,ads:6000}]}
const shops:PulseShop[]=['wildberries','ozon','yandex'].map(market=>({
  id:market,label:'Тест',market,periods:['2026-02-01/2026-02-07','2026-02-08/2026-02-14'],
  count:2,revision:'a',lines:[],suggestions:{},profitBasis:[item],
  losses218:{items:[{sku:'A239',status:'open',label:'Акт',reason:'Недостача',outstanding:103,refs:['Акт:4']}]}
}))
const values=Object.fromEntries(shops.map(s=>[s.id,[{item,before:30000n,after:22000n,ready:true,cost:5000n}]]))
const d=digest(shops,values,null)
const {plans,claims}=restore(d.reports,values,d.investigations)
if(plans.length!==3||claims.length!==3||claims.some(c=>!c.text.includes('1,03')))throw Error('isolation')
for(const plan of plans){
 if(plan.best?.target!==10889n||plan.best.gain!==8001n||plan.best.kind!=='price')throw Error('price')
 if(plan.ordered.find(o=>o.kind==='freight')?.gain!==5000n||plan.ordered.find(o=>o.kind==='ads')?.gain!==3000n)throw Error('alternatives')
}
if(restore(d.reports,{},d.investigations).plans.length)throw Error('cost')
if(restore(d.reports.map(r=>({...r,shop:{...r.shop,losses218:{items:[]}}})),values,d.investigations).claims.length)throw Error('stale')

