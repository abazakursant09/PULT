import {economy82,save82,type Shop82} from './economy82'
const disk=new Map<string,string>()
const d={getItem:(k:string)=>disk.get(k)??null,setItem:(k:string,v:string)=>{disk.set(k,v)}}
const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const s={id:'o',costScope:'test',market:'ozon',periods,native81:periods.map(period=>({sku:'X',period,sales:7000,qty:1,net:5000,commission:1000,ads:500,logistics:500,refunds:0,stock:null,barcode:null,pack:null,name:null,refs:['line'],missing:[]}))} as unknown as Shop82
function check(amount:bigint|null,shop=s){
 for(const i of [0,5])if(economy82([shop],d)[i].rows[0].amount!==amount)throw Error('unexpected amount '+i)
}
check(null)
save82(d,s,'X','',[5000,100],true)
check(-100n)
if(economy82([s],d)[3].rows.reduce((v,r)=>v+(r.amount??0n),0n)!==-100n)throw Error('loss subtotal')
check(null,{...s,id:'other'})
check(null,{...s,costScope:'other'})
save82(d,s,'X',periods[1],[4200,0])
check(800n)
check(null,{...s,native81:[...s.native81!,s.native81![1]]})
check(null,{...s,native81:s.native81!.map(r=>({...r,refunds:100}))})
save82(d,s,'X',periods[1],null)
check(null)
