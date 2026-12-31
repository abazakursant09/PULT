import {classify,optimize} from './assortment'

type Row=ReturnType<typeof classify>[number]
type Event={id:string;day:number;amount:number}
type Loan={principal:number;fee:number;due:number}
export type Rolling={lag:number;loan:Loan;later:Event[];moves:{id:string;until:number}[]}
const b=BigInt,z=b(0)
const min=(a:bigint,c:bigint)=>a<c?a:c
const days=()=>Array<bigint>(91).fill(z)
type Order={day:number;spend:bigint;gain:bigint;items:string[];plan:Map<string,number>}
function inputs(rows:Row[]){
  const events=new Map<string,Event>(),moves=new Map<string,number>()
  let loan:Loan|undefined
  if(!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.data.asOf)).size!==1)return null
  for(const r of rows){
    const t=r.data.calendar,p=t?.rolling
    if(!t?.payments||!p)return null
    if(loan&&JSON.stringify(loan)!==JSON.stringify(p.loan))return null
    loan=p.loan
    for(const e of [...t.payments,...p.later]){
      const old=events.get(e.id)
      if(old&&(old.day!==e.day||old.amount!==e.amount))return null
      events.set(e.id,e)
      const until=p.moves.find(m=>m.id===e.id)?.until??e.day
      if(moves.has(e.id)&&moves.get(e.id)!==until)return null
      moves.set(e.id,until)
    }
  }
  return {events:[...events.values()],moves,loan:loan!}
}

export function rolling(rows:Row[],opening:bigint,reserve:bigint,delay=7){
  const config=inputs(rows)
  if(!config||opening<reserve||reserve<z||delay<0||!Number.isInteger(delay))return null
  const {events,moves,loan}=config
  const shifts=events.filter(e=>moves.get(e.id)!>e.day).map(e=>({...e,until:moves.get(e.id)!}))
  // Only extra sales that would otherwise be missed fund new batches.
  const unmet=rows.map(({data:d})=>{
    let free=d.stock-d.reserved
    return Array.from({length:91},(_,i)=>{
      if(!i)return 0
      if(i===d.calendar!.eta)free+=d.incoming
      const need=Math.ceil(i*d.demand/7)-Math.ceil((i-1)*d.demand/7)
      const miss=Math.max(0,need-free)
      free=Math.max(0,free-need)
      return miss
    })
  })
  function simulate(late:number,move:boolean,borrow:boolean,fixed?:Order[]){
    const debits=days(),credits=days(),sales=days(),returns=days(),orders:Order[]=[]
    for(const e of events){
      const day=e.amount>0?e.day+late:move?moves.get(e.id)!:e.day
      if(day>90)continue
      if(e.amount>0)credits[day]+=b(e.amount)
      else debits[day]-=b(e.amount)
    }
    const fee=borrow?b(loan.fee):z
    if(borrow)debits[loan.due]+=b(loan.principal)+fee
    let cash=opening+(borrow?b(loan.principal):z),low=opening,afterDue:bigint|null=null
    let first=0,spend=z,realized=z,recycled=z
    const windows=[]
    for(let day=1;day<=90;day++){
      cash-=debits[day]
      if((day-1)%7===0){
        let future=cash,limit=cash
        for(let i=day+1;i<=90;i++){
          future+=credits[i-1]-debits[i]
          limit=min(limit,future)
        }
        const offers=rows.map((r,j)=>{
          const t=r.data.calendar!
          const lead=t.production+t.shipping+t.intake
          const gap=unmet[j].slice(day+lead,day+7).reduce((a,c)=>a+c,0)
          return {...r,gap}
        })
        const selected=fixed?fixed.find(o=>o.day===day)?.plan??new Map<string,number>():
          limit<reserve?new Map<string,number>():optimize(offers,limit,reserve)?.plan
        if(!selected)return null
        const batch:Order={day,plan:selected,spend:z,gain:z,items:[]}
        for(const [j,r] of offers.entries()){
          const q=selected.get(r.id)
          if(!q)continue
          const d=r.data,t=d.calendar!,lag=t.rolling!.lag+late
          const price=b(q)*r.cost+b(d.fixed)
          batch.items.push(r.market+' · '+r.sku+' × '+q)
          batch.spend+=price
          batch.gain+=b(q)*r.margin-b(d.fixed)
          let left=q
          for(let i=day+t.production+t.shipping+t.intake;i<=Math.min(day+6,90)&&left;i++){
            const qty=Math.min(left,unmet[j][i])
            left-=qty
            sales[i]+=b(qty)*r.margin
            const receipt=b(qty)*b(d.netUnit)
            if(i+lag<=90){credits[i+lag]+=receipt;returns[i+lag]+=receipt}
          }
          realized-=b(d.fixed)
        }
        if(selected.size){
          orders.push(batch)
          spend+=batch.spend
          cash-=batch.spend
        }
      }
      low=min(low,cash)
      if(day>=loan.due)afterDue=afterDue===null?cash:min(afterDue,cash)
      if(!first&&cash<reserve)first=day
      realized+=sales[day]
      recycled+=returns[day]
      cash+=credits[day]
      if(day===30||day===60||day===90)windows.push({day,cash,low,spend,recycled,gain:realized-fee,count:orders.length})
    }
    return {windows,low,orders,first,move,gain:realized-fee,headroom:afterDue!-reserve}
  }
  function choose(late:number,borrow:boolean){
    const base=simulate(late,false,borrow)
    if(!shifts.length)return base
    const moved=simulate(late,true,borrow)
    if(!base||!moved)return null
    return !moved.first&&(base.first||moved.gain>base.gain)?moved:base
  }
  const normal=choose(0,false),own=choose(delay,false),debt=choose(delay,true)
  if(!normal||!own||!debt)return null
  const replay=simulate(delay,normal.move,false,normal.orders)!
  const advantage=debt.gain-own.gain
  const feeLimit=min(advantage+b(loan.fee),debt.headroom+b(loan.fee))
  const withdrawal=own.first?null:own.low-reserve
  return {normal,replay,own,debt,loan,shifts,advantage,feeLimit,withdrawal}
}
