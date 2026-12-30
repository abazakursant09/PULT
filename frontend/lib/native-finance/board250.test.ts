import {board250,csv250} from './board250'
import {digest} from './home236'
import type {PulseShop,ProfitSku} from './types'
const p={qty:10,sales:100000,fee:10000,delivery:7000,ads:3000,other:0,refunds:0,previous:0,current:0}
const shops:PulseShop[]=['wildberries','ozon','yandex'].map(market=>{
  const item:ProfitSku={sku:'A',unit:'шт',net:false,pair:[p,{...p,delivery:12000,ads:6000}]}
  return {id:market,label:market,market,periods:['2026-02-01/2026-02-07','2026-02-08/2026-02-14'],count:2,revision:'a',lines:[],suggestions:{},profitBasis:[item]}
})
const values=Object.fromEntries(shops.map(s=>[s.id,[{item:s.profitBasis![0],before:30000n,after:22000n,ready:true,cost:5000n}]]))
const d=digest(shops,values,null)
const {entries,lines}=board250(d,values,null,50000n)
if(entries.length!==3||lines.some(l=>!l.group||!l.action||l.amount!==null&&typeof l.amount!=='bigint'))throw Error('board')
const evidence={id:'C1',period:shops[0].periods[1],status:'verified',spend:'60,00 ₽',refs:['Акт:4'],skus:[{sku:'A',retained:10,adSpend:'60,00 ₽',afterAds:'720,00 ₽',refs:['Строка 3']}]}
const sample={...shops[0],campaignContribution:[evidence]}
const decisions=board250(digest([sample],values,null),values,null,null)
if(!decisions.lines.some(l=>l.title==='Кампания C1'&&l.amount===22000n))throw Error('campaign double count')
const bad={...sample,campaignContribution:[{...evidence,spend:'60.00'}]}
if(!board250(digest([bad],values,null),values,null,null).lines.some(l=>l.title==='Кампания C1'&&l.status==='hold'))throw Error('campaign format')
if(!lines.some(l=>l.group==='Стратегия')||!lines.some(l=>l.group==='Ассортимент'))throw Error('missing group')
if(board250(digest(shops,{},null),{},null,null).entries.length)throw Error('missing costs')
const csv=csv250([{...lines[0],title:'=1+1',amount:-2799n}])
if(!csv.includes("'=1+1")||!csv.includes(';-27,99;'))throw Error('csv')
console.log('all three',entries.length,lines.length,[...new Set(lines.map(l=>l.group))])
