import type {Context,Insight} from './types250'
import {economics451} from './economics451'
import {coverage456} from './coverage456'
import {charges461} from './charges461'
import {claim466} from './claim466'

export function owner470(ctx:Context):Insight[]{
  const checks=charges461(ctx)
  const bridge=economics451(ctx)
  const topic=(name:string,items:Insight[])=>items.map(l=>({...l,group:'Разбор',title:name+' · '+l.title}))
  return [
    ...topic('Экономика товара',bridge),
    ...topic('Полнота расчёта',coverage456(ctx,bridge)),
    ...topic('Удержания',checks),
    ...topic('Черновики',claim466(checks.map(({referenceCents,...l})=>({...l,amount:referenceCents??null}))).map(l=>({...l,amount:null}))),
  ]
}
