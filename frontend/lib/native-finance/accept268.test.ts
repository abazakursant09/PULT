import {economy82,save82,type Shop82} from './economy82'
import {key239} from './pilot239'
import {fingerprint469} from './expenses469'
const data=new Map<string,string>()
const disk={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const stores=['ozon','wildberries','yandex'].map((market,i)=>({
 id:'store'+i,label:'Тест',revision:'r1',costScope:'synthetic',market,periods,
 native81:periods.map((period,t)=>({sku:'shared',period,sales:150000,qty:10,net:120000-t*1000,
 commission:15000,ads:5000,logistics:10000+t*1000,refunds:0,storage:0,other:0,stock:3,
 barcode:null,pack:null,name:null,refs:['sheet!'+(i+1)],missing:[]}))
} as unknown as Shop82))
const run=()=>economy82(stores,disk).slice(53)
for(const s of stores)save82(disk,s,'shared','',[5000,100],true)
const [a,b]=stores
const check=(s:Shop82,sum:bigint|null)=>{
 const cards=run()[1].rows.filter(r=>r.store===s.id)
 if(!cards.length||cards[0].amount!==sum)throw Error(cards.map(c=>c.title+' '+c.amount+' '+c.action).join(';'))
}
check(a,null)
disk.setItem(key239(a),JSON.stringify(['10','20','0',fingerprint469(a)]))
check(a,65000n)
check(b,null)
disk.setItem(key239(b),JSON.stringify(['0','0','0',fingerprint469(b)]))
check(b,68000n)
a.native81!.push(a.native81![1])
check(a,null)
check(b,68000n)
a.native81!.pop()
check(a,65000n)
for(const s of stores){
 const row=s.native81![1]
 const original=row.logistics!
 row.logistics=original+1
 check(s,null)
 for(const i of [0,5,26,42,53,54]){
   if(economy82(stores,disk)[i].rows.some(r=>r.store===s.id&&(r.amount!==null||r.status!=='hold')))throw Error('Сумма при расхождении: '+i)
 }
 if(s!==a)check(a,65000n)
 row.logistics=original
}
check(a,65000n)
for(const section of run()){
 console.log(section.name,section.rows.length)
 if(section.rows.some(r=>!r.action||/undefined|NaN|Infinity/.test(r.title+r.detail+r.action)))throw Error(section.name)
}
