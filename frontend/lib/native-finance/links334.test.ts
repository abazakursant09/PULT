import {csv250} from './board250'
import {links334} from './links334'
import type {Insight} from './types250'
import {risk} from './risk207'
import {cap68} from './stock68'
import type {Item68} from './input68'

const row:Insight={store:'A',sku:'001',status:'check',amount:100n,title:'Расход',detail:'Источник: 1',action:'Сверить'}
const second={...row,store:'B',amount:900n}
const other={...row,action:'Проверить тариф'}
const proof={...row,detail:'Источник: 2'}
const missing={...row,amount:null}
const rows=links334([{name:'Очередь',rows:[{...row,action:'Сначала проверить'}]},
  {name:'Расходы',rows:[row,row,missing,second,other,proof]}])
if(rows.length!==5 || rows[0].store!=='B' || rows[1].amount!==null ||
   !rows.some(r=>r.action===other.action) || !rows.some(r=>r.action===row.action) ||
   !rows.some(r=>r.detail===proof.detail && r.action===proof.action)) throw Error('Порядок, варианты и ссылки')
const csv=csv250([row,{...row},other,proof,second,missing,{...row,amount:0n}])
if(csv.split('\r\n').length!==7 || !csv.includes('Источник: 2')) throw Error('Только идентичные решения')
const item:Item68={store:'A',sku:'001',market:'ozon',period:'2026-04',sales:null,net:null,
  ads:null,cost:null,previous:null,missing:[],group:null,days:null,qty:9,stock:3,incoming:1}
for(const incoming of [null,0,1,6,12,-1,0.5]){
  if(cap68({...item,incoming})!==risk(item.stock,item.qty,incoming)) throw Error('Потребность после поступлений')
}
