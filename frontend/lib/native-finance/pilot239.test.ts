import { key239,pilot239 } from './pilot239'
import { fingerprint469 } from './expenses469'
import { profit82 } from './profit82'
import type { Group85 } from './plan85'
import type { Insight } from './types250'

const period='2026-02-01/2026-02-28'
const a={period,sku:'01',net:2000,qty:2,unit:300,cogs:600,extra:100,profit:1300,reason:'',refs:['Акт 1']}
const b={...a,sku:'02',net:0,profit:-700,refs:['Акт 2']}
const g={shop:{market:'ozon',id:'А',costScope:'scope',periods:['2026-01-01/2026-01-31',period],
  native81:[a,b]},current:[a,b],before:new Map(),duplicate:false} as unknown as Group85
const cards=profit82(g.current,'А')
const total:Insight={...cards[0],sku:undefined,amount:600n,title:'Вклад ассортимента'}
const sections=[[...cards,{...cards[0],store:'Б'}],[],[],[],[],[total,{...total,store:'Б'}]]
const key=key239(g.shop)
const stamp=fingerprint469(g.shop)
const disk={getItem:(k:string)=>k===key?JSON.stringify(['1,01','2.50','0',stamp]):null}
const [fact]=pilot239(g,sections,disk)
if (fact.status!=='fact' || fact.amount!==249n || fact.store!=='А' ||
    !fact.detail.endsWith(' Источник: Акт 1; Акт 2')) throw Error('Сверка и общие расходы')
for (const [tax,expected] of [['0',600n],['6',0n],['7',-100n]] as const) {
  if (pilot239(g,sections,{getItem:()=>JSON.stringify([tax,'0','0',stamp])})[0].amount!==expected)
    throw Error('Знак прибыли и явный ноль')
}
function hold(rows:Insight[]) {
  if (rows[0]?.status!=='hold' || rows[0].amount!==null) throw Error('Не подтверждено')
}
for (const raw of [null,'{','["","0","0"]','["0","0"]','["0","0",0]','["0","0","-1"]'])
  hold(pilot239(g,sections,{getItem:()=>raw}))
hold(pilot239(g,sections,{getItem:()=>{throw Error('disk')}}))
for (const bad of ['',0,'-1']) hold(pilot239(g,sections,{getItem:()=>JSON.stringify([bad,'0','0',stamp])}))
hold(pilot239({...g,duplicate:true},sections,disk))
hold(pilot239({...g,current:g.current.slice(1)},sections,disk))
hold(pilot239(g,[[cards[0],cards[0]],[],[],[],[],[total]],disk))
hold(pilot239(g,[cards,[],[],[],[],[{...total,amount:601n}]],disk))
for (const change of [{net:null},{extra:null},{unit:null},{profit:-699},{cogs:0},{reason:'Нет затрат'}])
  hold(pilot239({...g,current:[g.current[0],{...g.current[1],...change}]},sections,disk))
for (const change of [{id:'Б'},{costScope:'x'},{market:'wildberries'},{periods:['a','b']}])
  if (key239({...g.shop,...change})===key) throw Error('Изоляция магазина и периода')
