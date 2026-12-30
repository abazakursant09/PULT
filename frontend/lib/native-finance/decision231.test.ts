import {risk} from './risk231'
import {stats} from './stats231'
import {solve} from './solve228'
import {options} from './options228'
import type {Input} from './types228'
const names=['А','Б']
const input:Input={
  terms:Object.fromEntries(names.map(n=>[n,{enabled:true,minimum:0,free:null,freight:0}])),
  budget:100000,
  rates:names.map((supplier,i)=>({supplier,article:'01',unit:'шт.',minimum:1,price:i?9500:9000,ref:'Прайс'})),
  needs:[{product:'Модель',unit:'шт.',qty:10,parts:[{market:'ozon',store:'1',sku:'01',qty:10,net:15000,target:2000}],
    offers:names.map(supplier=>({supplier,article:'01',qty:10,defects:0,available:1,packing:0,confirmed:true}))}]
}
const history=stats(input.rates.map((r,i)=>({...r,product:'Модель',date:'2026-01-01',qty:10,usable:i?10:8,cost:10*r.price,days:i?5:9,late:0})))
const plan=(x:Input)=>solve(x.needs.map(n=>options(n,x)),x)
const before=plan(input),after=plan(risk(input,history,null))
if(before.orders[0].name!=='А'||before.gain!==60000||after.orders[0].name!=='Б'||after.gain!==55000)
  throw Error('Не учтено снижение доли годных')
if(plan(risk(input,history,4)).orders.length)throw Error('Не учтён срок')
if(plan(risk(input,history,5)).orders[0].name!=='Б')throw Error('Ошибка границы срока')
if(plan(risk({...input,budget:94999},history,null)).gain!==30000)throw Error('Ошибка доступного бюджета')

