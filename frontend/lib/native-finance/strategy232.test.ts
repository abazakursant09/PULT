import {strategy,decision} from './strategy232'
import {solve} from './solve228'
import {options} from './options228'
import {effect} from './effect232'
import type {Input} from './types228'
const names=['А','Б']
const input:Input={budget:120000,terms:Object.fromEntries(names.map(s=>[s,{enabled:true,minimum:0,freight:0,free:null}])),
  rates:names.map((supplier,i)=>({supplier,article:'01',unit:'шт.',minimum:1,price:i?10500:10000,ref:'Прайс'})),
  needs:[{product:'Модель',unit:'шт.',qty:10,parts:[{market:'ozon',store:'1',sku:'01',qty:10,net:15000,target:2000}],
    offers:names.map(supplier=>({supplier,article:'01',qty:5,defects:0,available:2,packing:0,confirmed:true}))}]}
const groups=input.needs.map(n=>options(n,input))
const best=solve(groups,input)
const review=(split:boolean)=>strategy({count:0,rows:[]},[],input,groups,best,split)
const mix=review(true)
if(mix.plan.orders.length!==2||mix.plan.cost!==102500||mix.best.gain-mix.plan.gain!==2500)throw Error('Распределение')
const order=best.orders[0]
const snap=decision(order,review(false))
if(snap.baseline!==105000||snap.expected!==100000)throw Error('Резерв')
const result=effect([{order,date:'2025-01-01',closed:'2025-01-05',due:null,received:[10],paid:100000,bad:[0],decision:snap}])
if(result[0].saving!==5000||result[0].difference!==0)throw Error('Отклонение')

