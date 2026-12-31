import type {Lot85} from './types85'

function gcd(a:bigint,b:bigint){
  while(b)[a,b]=[b,a%b]
  return a
}

// Bounded, whole-unit purchases. Input order is the deterministic tie-breaker.
export function optimize85(lots:Lot85[],limit:bigint):number[]|null{
  if(limit<0n||lots.some(l=>l.cost<=0n||l.gain<=0n||!Number.isSafeInteger(l.max)||l.max<0))return null
  const qty=lots.map(()=>0)
  const feasible=lots.map((l,i)=>({...l,i})).filter(l=>l.max&&l.cost<=limit)
  if(!feasible.length)return qty
  const total=feasible.reduce((s,l)=>s+l.cost*BigInt(l.max),0n)
  if(total<=limit){
    for(const l of feasible)qty[l.i]=l.max
    return qty
  }
  const step=feasible.reduce((d,l)=>gcd(d,l.cost),0n)
  if(feasible.every(l=>l.cost===step)){
    let left=limit/step
    for(const l of feasible.sort((a,b)=>a.gain===b.gain?a.i-b.i:a.gain>b.gain?-1:1)){
      const take=left<BigInt(l.max)?left:BigInt(l.max)
      qty[l.i]=Number(take)
      left-=take
    }
    return qty
  }
  // Split each bounded lot into binary chunks; store immutable decisions per chunk.
  if(limit/step>250000n)return null
  const cap=Number(limit/step)
  const chunks:{i:number;n:number;w:number;v:bigint}[]=[]
  for(const l of feasible){
    const weight=Number(l.cost/step)
    let remaining=Math.min(l.max,Math.floor(cap/weight))
    for(let k=1;remaining>0;k*=2){
      const n=Math.min(k,remaining)
      chunks.push({i:l.i,n,w:n*weight,v:BigInt(n)*l.gain})
      remaining-=n
    }
  }
  if((cap+1)*chunks.length>12000000)return null
  const dp=Array<bigint|null>(cap+1).fill(null)
  dp[0]=0n
  const selected=new Uint8Array(chunks.length*(cap+1))
  chunks.forEach(({w,v},j)=>{
    for(let x=cap;x>=w;x--){
      const prev=dp[x-w]
      if(prev===null)continue
      const best=dp[x]
      if(best===null||prev+v>best){
        dp[x]=prev+v
        selected[j*(cap+1)+x]=1
      }
    }
  })
  let x=0
  for(let i=1;i<=cap;i++)if(dp[i]!==null&&dp[i]!>dp[x]!)x=i
  for(let j=chunks.length-1;j>=0;j--)if(selected[j*(cap+1)+x]){
    const {i,n,w}=chunks[j]
    qty[i]+=n
    x-=w
  }
  return qty
}
