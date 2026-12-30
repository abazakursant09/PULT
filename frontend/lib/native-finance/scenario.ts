import {roundDriverDivision as round} from './money'

export type Trial={
  demand:number; raw:number; shift:number; spread:number; runs:number; baselineError:number; correctedError:number
  base:number; test:number; control:number; treated:number; stock:number; forward:number; reverse:number
  fixed:number; rates:number[]; baseRate:number
  ads?:{control:number;exposed:number;attributed:number;spend:number;extraCosts:number}
}
const b=BigInt,z=b(0),one=b(1),scale=b(10000)
function calculate(t:Trial,cost:bigint,price:number,units:bigint,rate:number){
  const keep=scale-b(rate)
  const needed=(units*scale+keep-one)/keep
  const orders=needed>b(t.stock)?b(t.stock):needed
  const sold=orders===needed?units:orders*keep/scale
  const returns=orders-sold
  const reverse=returns*b(t.reverse)
  const value=sold*(b(price)-cost)-orders*b(t.forward)-reverse-b(t.fixed)
  return {units,needed,orders,sold,returns,reverse,value}
}
export function simulate(t:Trial,cost:bigint){
  const base=calculate(t,cost,t.base,b(t.demand),t.baseRate)
  const cases=[-1,0,1].map((step,i)=>{
    const target=round(b(Math.max(0,t.demand+step*t.spread))*b(t.treated),b(t.control))
    return calculate(t,cost,t.test,target,t.rates[2-i])
  })
  const central=cases[1]
  const blocked=[base,...cases].some(c=>c.needed>b(t.stock))
  const maxOrders=[base,...cases].reduce((n,c)=>c.needed>n?c.needed:n,z)
  // Exact threshold over feasible whole units. Fractional returns can cause
  // a non-monotone step, so use the last failing point, not binary search.
  let threshold:bigint|null=null
  if(!blocked&&base.sold<=b(10000)&&base.value>z){
    for(let n=base.sold;n>z;n-=one){
      const candidate=calculate(t,cost,t.test,n,t.rates[1])
      if(candidate.sold!==n||candidate.value<base.value)break
      threshold=n
    }
  }
  const ad=t.ads
  const lift=ad?ad.exposed-ad.control:0
  const ads=ad?{lift,overlap:Math.max(0,ad.attributed-Math.max(0,lift)),
    gain:b(lift)*(b(t.base)-cost)-b(ad.spend)-b(ad.extraCosts)}:null
  return {base,cases,central,maxOrders,blocked,threshold,ads}
}
