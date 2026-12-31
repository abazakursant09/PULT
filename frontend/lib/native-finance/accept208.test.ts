import {economy82,save82,type Shop82} from './economy82'
const values=new Map<string,string>()
const disk={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}}
const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const stores=['ozon','wildberries','yandex'].map((market,i)=>({
  id:'market'+i,costScope:'training',market,periods,
  native81:periods.map((period,t)=>({sku:'same',period,sales:150000+t*10000,qty:10,
    net:120000+t*9000,commission:15000+t*1000,ads:5000,logistics:10000,refunds:0,stock:3,
    barcode:null,pack:null,name:null,refs:['sheet!'+(i+1)],missing:[]}))
} as unknown as Shop82))
const run=()=>economy82(stores,disk).slice(42,53)
if(run()[0].rows.some(r=>r.status==='fact'&&r.amount!=null))throw Error('costless')
for(const [i,s] of stores.entries())save82(disk,s,'same','',[5000+i*100,100],true)
const initial=run()
const text=(v:unknown)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x)
if(text(initial)!==text(run()))throw Error('repeat')
for(const section of initial){
 console.log(section.name,section.rows.length,section.rows[0]?.title,section.rows[0]?.detail.slice(0,130))
 if(section.rows.some(r=>!r.store||!r.action||!r.title||/NaN|undefined|Infinity/.test(r.title+r.detail+r.action)))throw Error(section.name)
}
if(initial[0].rows.length<3)throw Error('shops')
const wb=()=>text(run().map(x=>x.rows.filter(r=>r.store==='market1')))
const stable=wb()
const oz=stores[0].native81!
oz.push(oz[1])
if(wb()!==stable)throw Error('cross-store')
if(run()[0].rows.some(r=>r.store==='market0'&&r.status==='fact'&&r.amount!=null))throw Error('duplicate')
oz.pop()
if(text(initial)!==text(run()))throw Error('restore')

