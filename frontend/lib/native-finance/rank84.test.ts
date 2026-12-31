import {choose84} from './options84'
import {sort84,rank84} from './rank84'
import type {Econ82} from './economy82'
const one={effect:4000n,stress:200n,capital:1500n,label:'Партия',action:'Сверить'}
const two={...one,stress:300n,effect:900n}
const three={...two,capital:0n,label:'Цена'}
const list=choose84([null,one,two,three,{...two,stress:-1n},{...one,stress:0n}])
if(list.length!==3||list[0]!==three||list[1]!==two||choose84(list,0n).length!==1)throw Error('risk or tie')
const row:Econ82={sku:'A',period:'2026-08-01/2026-08-31',qty:30,sales:300000,commission:30000,
  unit:5000,profit:90000,cogs:150000,net:243000,stock:10,extra:3000,name:null,barcode:null,pack:null,
  logistics:22000,ads:5000,storage:null,other:null,reason:'',refunds:0,refs:['file1'],missing:[]}
const older={...row,period:'2026-07-01/2026-07-31'}
const best=rank84(row,older,'A')
if(best.status!=='model'||!best.amount||best.amount<=0n)throw Error('missing scenario')
const held=rank84({...row,profit:null},older,'B')
if(held.amount!==null||rank84(row,{...older,pack:3},'A').amount!==null)throw Error('mixed variants')
const ranked=[held,best]
sort84(ranked)
if(ranked[0]!==best)throw Error('ranked hold')
const low={...row,stock:1,sales:180000,commission:18000,profit:3000,net:156000}
if(rank84(low,undefined,'A').amount!==null)throw Error('no stock for historical price volume')
const ready=rank84({...low,stock:30},undefined,'A')
if(!ready.amount||ready.option84?.capital!==0n)throw Error('available stock for price trial')
