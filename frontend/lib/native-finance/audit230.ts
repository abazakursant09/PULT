import type {Doc,Recovery} from './types230'
import type {Live} from './types229'
import {compare} from './compare230'
import {settle} from './settle230'
import {letter} from './letter230'

export type Receipt=Live & {reference?:string;documents?:Doc[];recovery?:Recovery}
export function audit(row:Receipt){
  const docs=row.documents??[]
  const id=row.reference?.trim()??''
  const rec=row.recovery??{refund:0,replaced:row.received.map(()=>0)}
  const balance=settle(row,rec)
  if(docs.length&&(!id||docs.length>2||new Set(docs.map(d=>d.kind)).size!==docs.length))
    throw Error('Выберите один счёт и одну накладную одного заказа.')
  const checks=docs.map(d=>compare(row.order,d,id))
  const note=docs.findIndex(d=>d.kind==='note')
  const quantities=note<0?null:checks[note].quantities
  const draft=docs.length&&(balance.open||checks.some(c=>c.issues.length))?
    'Заказ № '+id+'\n'+letter(row,docs,checks.map(c=>c.issues),row.closed?balance.open:0):''
  return {docs,id,rec,balance,checks,quantities,draft}
}
export function validateDocs(rows:Receipt[]){
  const seen=new Set<string>()
  for(const row of rows){
    const {id,docs}=audit(row)
    if(!id)continue
    for(const code of [['order',id],...docs.map(d=>[d.kind,d.number])]){
      const key=JSON.stringify([row.order.name,...code])
      if(seen.has(key))throw Error('Этот номер заказа или документа уже связан с другим заказом поставщика.')
      seen.add(key)
    }
  }
}
