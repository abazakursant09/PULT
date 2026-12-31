import {economy82,save82,type Shop82} from './economy82'
import {key85} from './plan85'
import {mark148,type Choice148} from './follow148'
const values=new Map<string,string>()
const disk={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}}
const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const stores=['ozon','wildberries','yandex'].map((market,i)=>({
  id:'shop'+i,costScope:'synthetic',market,periods,
  native81:periods.map((period,t)=>({sku:'shared',period,sales:150000+t*10000,qty:10,
    net:120000+t*9000,commission:15000+t*1000,ads:5000,logistics:10000,refunds:0,stock:3,
    barcode:null,pack:null,name:null,refs:['sheet!'+(i+1)],missing:[]}))
} as unknown as Shop82))
for(const [i,s] of stores.entries())save82(disk,s,'shared','',[5000+i*100,100],true)
disk.setItem(key85(stores),JSON.stringify(['100000','12000','5000','3000']))
const run=()=>economy82(stores,disk).slice(30,42)
const sections=run()
if(sections.length!==12)throw Error('missing')
const asText=(v:unknown)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x)
if(asText(sections)!==asText(run()))throw Error('unstable')
for(const {name,rows} of sections){
  console.log(name,rows.length,rows[0]?.title)
  if(!rows.length||rows.some(r=>!r.action||!r.title||/NaN|undefined|Infinity/.test(r.detail)))throw Error(name)
}
// Independent store economics must survive. Joint allocation must instead stop.
const unrelated=()=>asText(run().filter((_,i)=>[0,1,3,5].includes(i)).flatMap(x=>x.rows.filter(r=>r.store==='shop1')))
const before=unrelated()
stores[0].native81!.push(stores[0].native81![1])
if(before!==unrelated())throw Error('leaked between stores')
for(const i of [2,4])if(!run()[i].rows.every(r=>r.status==='hold'))throw Error('shared funds unsafe '+i)
stores[0].native81!.pop()
if(asText(sections)!==asText(run()))throw Error('restore')
const choice=(sections[0].rows as Choice148[]).find(r=>r.store==='shop0'&&r.mark148)?.mark148
const shop=stores[0]
if(!choice||!mark148(disk,shop,choice)||mark148(disk,shop,choice))throw Error('duplicate mark')
const sep='2026-09-01/2026-09-30'
const previous=shop.native81![1]
shop.periods=[periods[1],sep]
shop.native81=[previous,{...previous,period:sep}]
save82(disk,shop,'shared',sep,[5000,100])
if(!run()[11].rows.some(r=>r.title.startsWith('После решения')))throw Error('comparison')
previous.net!++
if(!run()[11].rows.some(r=>r.title==='Результат не сопоставлен'))throw Error('stale')

