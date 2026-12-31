import type {PulseShop} from './types'
import type {Row236} from './types236'
import type {Finding} from './types238'
import type {Choice} from './types239'
import {freight} from './freight239'
import {budget} from './budget239'
import {price} from './price239'
import {select} from './select239'
import {draft} from './draft239'
import {prevention} from './prevention239'

type Report={shop:PulseShop;needs:string[];scaled?:unknown;reason:string}
export type Plan={id:string;shop:PulseShop;sku:string;row:Row236;after:bigint;best:Choice|null;ordered:Choice[]}
export function restore(reports:Report[],values:Record<string,Row236[]>,findings:Finding[]){
  const plans:Plan[]=[]
  const claims:{id:string;title:string;text:string;scenario:Choice|null}[]=[]
  const missing:string[]=[]
  const seen=new Set<string>()
  const duplicates=new Set<string>()
  for(const {shop} of reports){
    if(seen.has(shop.id))duplicates.add(shop.id)
    seen.add(shop.id)
  }
  for(const {shop,scaled,needs,reason} of reports){
    if(duplicates.has(shop.id)||!shop.id.trim()){
      missing.push('Сверьте идентификаторы магазинов.')
      continue
    }
    for(const f of findings){
      if(f.level!=='confirmed')continue
      const text=draft(shop,f)
      if(text)claims.push({id:f.id,title:f.title,text,scenario:f.kind==='back'&&f.sku?prevention(shop,f.sku):null})
    }
    if(!scaled||needs.length||reason||!shop.profitBasis?.length){
      missing.push(shop.label+': '+(reason||needs[0]||'Нужна детализация по товарам.'))
      continue
    }
    const rows=values[shop.id]??[]
    for(const row of rows){
      const {item}=row
      if(!row.ready||row.cost==null||item.direct||!shop.profitBasis.includes(item))continue
      const options=[freight(row),budget(row),price(row)].filter((o):o is Choice=>o!=null)
      const {ordered,best}=select(options)
      if(ordered.length)plans.push({id:JSON.stringify([shop.id,item.sku]),shop,sku:item.sku,row,after:row.after,ordered,best})
      else missing.push(item.sku+': недостаточно сопоставимых продаж без возвратов для расчёта.')
    }
  }
  plans.sort((a,b)=>{
    const x=a.best?.gain??0n,y=b.best?.gain??0n
    return x===y?a.id.localeCompare(b.id):x>y?-1:1
  })
  return {plans,claims,missing:[...new Set(missing)]}
}
