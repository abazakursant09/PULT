import type {finishCalendar} from './calendar234'
import {profit} from './profit235'
import {runway} from './runway235'
import {advice} from './advice235'
import {rubles} from './conditions228'
import {rank} from './rank236'
import {totals} from './totals236'
import {adverseChanges} from './risks236'
import {coverage} from './coverage237'
import {history} from './history237'
import {normalize} from './normalize237'
import {audit} from './audit237'
import {verdict} from './verdict237'
import {steps} from './steps237'
import {investigate,investigationQueue} from './investigate238'
import type {Finding} from './types238'
import {prioritize} from './prioritize238'
import {repeat} from './repeat236'
import {recover} from './recover236'
import type {Action236,Row236} from './types236'
import type {PulseShop} from './types'

export type Snapshot={stamp:string;net:number|null;safe:number|null;gap:number|null;missing:string[];period?:string;withdrawal?:number|null}
export type Bridge={stamp?:string;inventory?:number|null;publish?:(v:Snapshot|null)=>void}
export function snapshot236(stamp:string,c:ReturnType<typeof finishCalendar>|undefined,edit:Record<string,string>,contribution:number|null,period?:string):Snapshot{
  const read=(key:string)=>edit[key]?rubles(edit[key]):null
  const cash={stamp,period,safe:c?.owner.safe??null,gap:c?.windows[4]?.gap??null}
  try{
    const p=profit(contribution,read('fixed235'),read('tax235'),!!period&&edit.verified235===JSON.stringify([period,contribution]))
    const taken=read('taken235'),delay=Number(edit.delay235??'7')
    const withdrawal=c&&taken!==null&&p.net!==null&&edit.delay235!==''&&Number.isInteger(delay)&&delay>=0&&delay<=90
      ?advice(p.net,taken,c.owner.safe,Math.max(...runway(c.today,c.opening,c.floor,c.events,delay).map(r=>r.gap)),c.purchase,0).take:null
    return {...cash,net:p.net,missing:p.missing,withdrawal}
  }catch{return {...cash,net:null,missing:['Проверьте суммы расходов и налога.']}}
}

export function digest(shops:PulseShop[],values:Record<string,Row236[]>,s:Snapshot|null){
  const tasks:Action236[]=[]
  const findings:Finding[]=[]
  if(s?.gap)tasks.push({id:'gap',title:'Проверить календарь платежей',detail:'Не хватает до резерва в ближайшие 90 дней. Сверьте даты до новой закупки.',amount:s.gap,tab:3,priority:3})
  let blocked=false
  const reports=shops.map(shop=>{
    const rows=(values[shop.id]??[]).filter(r=>shop.profitBasis?.includes(r.item))
    const needs=coverage(shop,rows)
    try{
      const saved=history(shop)
      const metrics=totals({...shop,lines:shop.lines.map(line=>{
        const match=saved.find(m=>line.key===(m.key==='ads'?'ads:net':m.key))
        return match?{...line,before:match.before,after:match.after,ref:match.ref}:line
      })})
      for(const m of saved)if(!metrics.some(x=>x.key===m.key))metrics.push(m)
      const conflicts=[...audit(shop,metrics),...audit(shop,metrics,'before')]
      if(conflicts.length){
        blocked=true
        tasks.push(...conflicts)
        return {shop,needs,metrics:[],adverse:[],stress:[],conflicts,reason:conflicts.map(a=>a.detail).join(' ')}
      }
      let scaled
      try{scaled=normalize(shop.periods,metrics)}
      catch(e){
        findings.push(...investigate(shop,[],false))
        return {shop,needs,metrics,adverse:[],stress:[],reason:e instanceof Error?e.message:'Проверьте периоды.'}
      }
      const adverse=adverseChanges(scaled.metrics)
      const actions=needs.length?[]:recover(shop,rows)
      const stress=repeat(adverse)
      const found=investigate(shop,rows,true)
      findings.push(...found)
      if(!found.length)tasks.push(...(actions.length?actions:steps(shop,adverse)))
      return {shop,needs,metrics,adverse,stress,scaled,reason:metrics.length?'':'Нужна детализация расходов или сверенные товары.'}
    }catch(e){blocked=true;return {shop,needs,metrics:[],adverse:[],stress:[],reason:e instanceof Error?e.message:'Проверьте отчёты.'}}
  })
  if(s?.safe==null)tasks.push({id:'cash',title:'Сверить план платежей',detail:'Нужны остаток денег, резерв и обязательства.',amount:null,tab:3,priority:0})
  if(s?.net==null)tasks.push({id:'cost',title:'Проверить расчёт прибыли',detail:s?.missing.join(' ')||'Сверьте периоды магазинов, затраты по SKU и расходы собственника.',amount:null,tab:s?.missing.some(x=>x.includes('SKU'))||!s?7:3,priority:0})
  const investigations=prioritize(findings)
  tasks.push(...investigationQueue(investigations))
  const result=verdict(shops,values,s,blocked)
  const missing=reports.find(r=>r.needs.length)
  if(result.amount!==null&&missing)return {reports,investigations,actions:rank(tasks),result:{title:'Результат недоступен',amount:null,detail:missing.needs[0]}}
  return {reports,investigations,actions:rank(tasks),result}
}
