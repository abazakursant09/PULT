import {snapshot236,digest} from './home236'
import {stock} from './stock236'
import type {PulseShop,ProfitSku} from './types'
const period='2026-02-01/2026-02-07'
const edit={fixed235:'1.01',tax235:'0.03',verified235:JSON.stringify([period,900])}
const s=snapshot236('v',undefined,edit,900,period)
if(s.net!==796||s.safe!==null||snapshot236('v',undefined,edit,901,period).net!==null)throw Error('profit')
const p={qty:2,sales:3000,refunds:0,fee:0,delivery:100,ads:100,other:0,previous:0,current:0}
const item={sku:'001',unit:'шт',net:true,pair:[p,{...p,ads:400,delivery:200}],
  assortment:{asOf:'2026-02-07',stock:5,reserved:1,incoming:20}} as ProfitSku
const values={one:[{item,ready:true,before:1300n,after:900n,cost:750n}]}
const shop:PulseShop={id:'one',label:'Тест',market:'ozon',count:2,revision:'1',lines:[],suggestions:{},periods:['2026-01-25/2026-01-31',period],profitBasis:[item]}
if(stock([shop],values).amount!==3750)throw Error('stock')
const d=digest([shop],values,{...s,safe:0,gap:1})
if(d.actions[0].id!=='gap'||d.reports[0].adverse[0].loss!==300||d.reports[0].stress[0].impact!==1200)throw Error('risk')
if(digest([{...shop,periods:[period,period]}],values,s).reports[0].stress.length)throw Error('overlap')
if(d.result.amount!==796||digest([shop],values,null).result.amount!==900)throw Error('profit vs contribution')
const months=['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
for(const market of ['ozon','wildberries','yandex']){
  const line={key:'delivery',before:100,after:201,ref:'Сводка:2',times:1,basis:[],points:[],title:'Логистика'}
  const conflict=digest([{...shop,market,lines:[line]}],values,s)
  if(conflict.result.amount!==null||conflict.actions[0]?.priority!==2)throw Error('one kopeck conflict '+market)
  const equal=digest([{...shop,market,periods:months,profitBasis:null,lines:[{...line,before:3000,after:3100}]}],{},null)
  if(equal.reports[0].adverse.length||equal.reports[0].scaled?.metrics[0].before!==3100)throw Error('days '+market)
}
