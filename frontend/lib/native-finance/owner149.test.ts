import {owner149} from './owner149'
import type {Group85} from './plan85'
import type {Econ82} from './economy82'
import {formatDriverMoney as rub} from './money'

const prior='2026-01-01/2026-01-10', period='2026-02-01/2026-02-20'
const a:Econ82 = {sku:'А',period,sales:5000,net:3500,cogs:1000,unit:100,qty:10,extra:0,
  profit:2500,commission:null,storage:null,other:null,ads:null,logistics:null,refunds:null,
  barcode:null,pack:null,name:null,stock:null,refs:['Акт'],missing:[],reason:''}
const b = {...a,sku:'Б',net:500,profit:-500}
const group:Group85 = {shop:{id:'М1',label:'Тест',market:'ozon',count:2,revision:'1',
  periods:[prior,period],lines:[],suggestions:{}},duplicate:false,current:[a,b],
  before:new Map([a,b].map(r=>[r.sku,{...r,period:prior,refs:['Архив']}]))}
const [card] = owner149(group,[])
if (card.store!=='М1' || card.amount!==2000n || card.status!=='fact' || !card.action.includes('Б'))
  throw Error('Единый итог и крупнейший убыток')
for (const s of [period,'2 из 2','Убыточных SKU: 1',rub(500n),rub(-100n,true),' Источник: Акт; Архив'])
  if (!card.detail.includes(s)) throw Error(s)
const foreign = {...card,store:'М2',sku:'А',status:'hold' as const,amount:null}
if (owner149(group,[[foreign]])[0].amount!==2000n) throw Error('Чужой магазин')
for (const patch of [{duplicate:true},{current:[a,a]},{current:[]},{current:[a,{...b,profit:null}]},
  {current:[a,{...b,refs:[]}]},{current:[a,{...b,period:prior}]},{current:[a,{...b,net:501}]}]) {
  const [row] = owner149({...group,...patch},[])
  if (row.amount!==null || row.status!=='hold') throw Error('Неполный или спорный итог')
}
const [partial] = owner149({...group,current:[{...a,profit:null},b]},[])
if (!partial.detail.includes('1 из 2') || !partial.detail.includes(rub(500n))) throw Error('Известный убыток')
const [changed] = owner149({...group,current:[{...a,pack:2},b]},[])
if (changed.amount!==2000n || changed.detail.includes('Архив')) throw Error('Изменилась упаковка')
const big = Number.MAX_SAFE_INTEGER
const huge = [a,b].map(r=>({...r,net:big,profit:big-1000}))
if (owner149({...group,current:huge},[])[0].amount!==2n*(BigInt(big)-1000n)) throw Error('Точность')
