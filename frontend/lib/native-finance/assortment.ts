export type Supply={
  calendar?:import('./stock-calendar').Terms|null
  asOf:string;stock:number;reserved:number;incoming:number;limit:number;fixed:number
  pack:number;minimum:number;netUnit:number;revenue:number;demand:number;series:number[]
  supplierSku:string;peer?:string;overlap?:number
}
export type Entry={id:string;shop:string;market:string;sku:string;unit:string;data:Supply;cost:bigint;before:bigint;after:bigint}
const b=BigInt,z=b(0)
export function abc(values:bigint[]){
  const total=values.reduce((n,x)=>x>z?n+x:n,z)
  const map=new Map<bigint,string>()
  let prior=z
  for(const x of [...values].sort((a,c)=>a>c?-1:a<c?1:0)){
    if(!map.has(x))map.set(x,x<=z?'—':prior*b(100)<total*b(80)?'A':prior*b(100)<total*b(95)?'B':'C')
    if(x>z)prior+=x
  }
  return values.map(x=>map.get(x)!)
}
export function xyz(series:number[]){
  const avg=series.reduce((a,x)=>a+x,0)/series.length
  if(!avg)return '—'
  const cv=Math.sqrt(series.reduce((a,x)=>a+(x-avg)**2,0)/series.length)/avg
  return cv<=0.1?'X':cv<=0.25?'Y':'Z'
}
export function classify(entries:Entry[]){
  const revenue=abc(entries.map(e=>b(e.data.revenue))),profit=abc(entries.map(e=>e.after))
  return entries.map((e,i)=>{
    const d=e.data,free=d.stock-d.reserved
    const excess=Math.max(0,free-d.demand)
    const gap=Math.max(0,d.demand-free-d.incoming)
    const peer=entries.find(x=>x.shop===e.shop&&x.sku===d.peer)
    const rival=entries.some(x=>x.shop===e.shop&&x.data.peer===e.sku)
    const margin=b(d.netUnit)-e.cost
    const exit=e.before<z&&e.after<z&&margin<=z
    const hold=!!d.peer||rival||margin<=z||e.cost<=z||e.after<z
    return {...e,peer,exit,hold,margin,gap,excess,frozen:b(excess)*e.cost,
      classes:[revenue[i],profit[i],xyz(d.series)].join(' / ')}
  })
}
type Row=ReturnType<typeof classify>[number]
type State={spend:bigint;gain:bigint;units:number;plan:Map<string,number>}
const empty=():State=>({spend:z,gain:z,units:0,plan:new Map()})
// Pareto frontier. Within a supplier SKU preserve BOTH quantity and budget.
function prune(states:State[],shared:boolean){
  states.sort((a,c)=>a.spend<c.spend?-1:a.spend>c.spend?1:a.gain>c.gain?-1:a.gain<c.gain?1:0)
  const best=new Map<number,bigint>()
  return states.filter(s=>{
    const key=shared?s.units:0
    if((best.get(key)??b(-1))>=s.gain)return false
    best.set(key,s.gain);return true
  })
}
export function optimize(rows:Row[],budget:bigint,reserve:bigint){
  if(reserve<z||reserve>budget||!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length||
    new Set(rows.map(r=>r.data.asOf)).size!==1)return null
  const groups=new Map<string,Row[]>()
  for(const r of rows){
    const key=r.data.supplierSku
    const group=groups.get(key)??[]
    if(group.length&&(group[0].unit!==r.unit||group[0].data.limit!==r.data.limit))return null
    group.push(r);groups.set(key,group)
  }
  const cap=budget-reserve
  let all=[empty()],steps=0
  for(const group of groups.values()){
    let part=[empty()]
    for(const r of group){
      if(r.hold)continue
      const d=r.data
      const next=part.slice()
      for(const s of part){
        for(let q=Math.ceil(d.minimum/d.pack)*d.pack;q<=Math.min(d.limit-s.units,r.gap);q+=d.pack){
          if(++steps>50000)return null
          const spend=s.spend+r.cost*b(q)+b(d.fixed)
          if(spend>cap)break
          const gain=r.margin*b(q)-b(d.fixed)
          if(gain>z)next.push({spend,gain:s.gain+gain,units:s.units+q,plan:new Map(s.plan).set(r.id,q)})
        }
      }
      part=prune(next,true)
    }
    const next:State[]=[]
    const options=prune(part,false)
    for(const a of all)for(const p of options){
      if(++steps>50000)return null
      if(a.spend+p.spend<=cap)next.push({spend:a.spend+p.spend,gain:a.gain+p.gain,units:0,plan:new Map([...a.plan,...p.plan])})
    }
    all=prune(next,false)
  }
  const best=all[all.length-1]
  return {...best,remaining:cap-best.spend}
}
