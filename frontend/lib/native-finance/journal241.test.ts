import {remember,journal,bookKey,accuracy} from './journal241'
import type {Saved} from './types240'
import type {PulseShop,ProfitSku} from './types'
const data=new Map<string,string>()
const disk={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
const a={qty:10,sales:100000,fee:10000,delivery:12000,ads:6000,other:0,previous:0,current:0,refunds:0}
const b={...a,qty:7,sales:76223,fee:7622,delivery:8400}
const periods=['01/07','08/14','15/21','22/28'].map(p=>p.split('/').map(x=>'2026-02-'+x).join('/'))
for(const market of ['wildberries','ozon','yandex']){
 const item:ProfitSku={sku:'A',unit:'шт',net:false,pair:[a,a]}
 const shop:PulseShop={label:'Тест',id:'a',costScope:market,market,periods:periods.slice(0,2),count:2,lines:[],revision:'1',suggestions:{},profitBasis:[item]}
 const row={item,before:22000n,after:22000n,cost:5000n,beforeCost:5000n,ready:true}
 const plan:Saved={scope:market,store:'a',market,sku:'A',unit:'шт',period:periods[1],basis:JSON.stringify(a),after:'22000',kind:'price',target:'10889',gain:'8001',threshold:8}
 if(journal(shop,row,disk).plans.length)throw Error('market leak')
 remember(disk,shop,row,{...plan,kind:'ads',target:'3000'})
 remember(disk,shop,row,plan)
 remember(disk,shop,row,plan)
 const nextItem:ProfitSku={...item,pair:[a,b]}
 const next={...shop,periods:periods.slice(1,3),profitBasis:[nextItem]}
 const now={...row,item:nextItem,after:19201n}
 const unknown=new Map<string,string>()
 const interim={getItem:(k:string)=>unknown.get(k)??null,setItem:(k:string,v:string)=>{unknown.set(k,v)}}
 remember(interim,shop,{...row,beforeCost:null})
 if(journal(next,now,interim).entry.points.length!==2)throw Error('inferred prior cost')
 const gap={...next,periods:[periods[1],periods[3]]}
 if(journal(gap,now,disk).entry.outcomes.length)throw Error('gap without saved period')
 remember(disk,next,now)
 const {entry,plans}=journal(next,now,disk)
 const series=[a,a,b].map((data,i)=>({period:periods[i],data,unit:'шт',net:false}))
 const verified={...next,archive253:{A:series}}
 if(journal(verified,now,disk).entry.points.length!==3)throw Error('lost verified history')
 series[0].data={...a,fee:a.fee+1}
 if(journal(verified,now,disk).entry.points.length!==2)throw Error('kept stale history')
 if(plans.length!==2||entry.points.length!==3||entry.outcomes.length!==1||!accuracy(entry.outcomes).includes('108,00'))throw Error('history mismatch')
 if(journal(next,{...now,before:22001n},disk).entry.outcomes.length)throw Error('stale')
 const recovered=journal(gap,now,disk).entry.outcomes
 if(recovered.length!==1||recovered[0].period!==periods[2])throw Error('incorrectly credited to newest period')
 data.set(bookKey(shop,row)!,'invalid')
 let rejected=false
 try{remember(disk,next,now)}catch{rejected=true}
 if(!rejected)throw Error('damaged storage')
}
