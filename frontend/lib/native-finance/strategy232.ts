import type {Input,Option,Order,Plan} from './types228'
import type {Fact} from './types231'
import type {Receipt} from './audit230'
import {reliability} from './reliability232'
import {forecast} from './forecast232'
import {spread} from './spread232'
import {backup} from './backup232'
import {effect} from './effect232'

export function strategy(archive:{rows:Receipt[];count:number},facts:Fact[],input:Input,groups:Option[][],best:Plan,split:boolean){
  const warnings:string[]=[]
  const choices=forecast(facts,input)
  let mix:ReturnType<typeof spread>=null
  let fallback:ReturnType<typeof backup>=[]
  if(best.orders.length){
    try{mix=spread(groups,input,best)}catch{warnings.push('Не удалось проверить все варианты распределения.')}
  }
  const plan=split&&mix?mix.plan:best
  if(plan.orders.length){
    try{fallback=backup(input,plan)}catch{warnings.push('Резервный план не рассчитан.')}
  }
  return {count:archive.count,closed:archive.rows.length,plan,best,mix,split:split&&!!mix,requested:split,
    fallback,choices,warnings,risks:reliability(archive.rows),results:effect(archive.rows)}
}
export type Review=ReturnType<typeof strategy>

function basket(orders:Order[]){
  const sums=new Map<string,number>()
  for(const order of orders)for(const line of order.lines){
    const k=JSON.stringify([line.product,line.unit])
    sums.set(k,(sums.get(k)??0)+line.good)
  }
  return JSON.stringify([...sums].sort(([a],[b])=>a.localeCompare(b)))
}
export function decision(order:Order,review:Review){
  const other=review.fallback.find(r=>r.name===order.name)?.alternative
  const baseline=review.plan.orders.length===1&&other&&basket(other.orders)===basket([order])?other.cost:null
  return {expected:order.goods+order.shipping+order.packing,baseline,qty:order.lines.map(l=>l.good)}
}
