import {board250,csv250} from './board250'
import {digest} from './home236'
import type {PulseShop,ProfitSku} from './types'
const p={qty:10,sales:100000,fee:10000,delivery:7000,ads:3000,other:0,refunds:0,previous:0,current:0}
const shops:PulseShop[]=['wildberries','ozon','yandex'].map((market,i)=>{
  const item:ProfitSku={sku:'Одинаковый',unit:'шт',net:false,pair:[p,{...p,delivery:12000+i,ads:6000}]}
  return {id:market,label:market,market,periods:['2026-02-01/2026-02-07','2026-02-08/2026-02-14'],count:2,revision:'a',lines:[],suggestions:{},profitBasis:[item]}
})
const values=Object.fromEntries(shops.map((s,i)=>[s.id,[{item:s.profitBasis![0],before:30000n,after:22000n-BigInt(i),ready:true,cost:5000n}]]))
const calculate=(stores:PulseShop[])=>board250(digest(stores,values,null),values,null,null).lines.filter(l=>l.group==='Разбор')
const rows=calculate(shops)
for(const shop of shops){
 const own=rows.filter(l=>l.store?.endsWith(' · '+shop.label))
 if(!own.length||csv250(own)!==csv250(calculate([shop])))throw Error('Нарушена изоляция: '+shop.id)
}
if(rows.some(l=>!l.action||!l.detail||!l.title||l.amount!==null&&typeof l.amount!=='bigint'))throw Error('Недостаточно оснований')
if(csv250(rows)!==csv250(calculate(shops)))throw Error('Повтор изменил расчёт')
if(!rows.some(r=>r.title.startsWith('Доставка · '))||!rows.some(r=>r.title.startsWith('Вклад · ')))throw Error('Нет разбора')
export {shops,values}
