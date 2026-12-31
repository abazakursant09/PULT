import type {Context,Insight} from './types250'

type Source=Pick<Insight,'title'|'sku'|'detail'|'action'|'status'>&{amount:number|null}
export function source350(ctx:Context):Insight[]{
  return ctx.shops.flatMap(shop=>{
    const records=(shop as typeof shop&{source350?:Source[]}).source350
    if(!Array.isArray(records))return []
    return records.flatMap(r=>{
      if(!r||!r.title||!r.action||!r.detail||!['fact','check','hold'].includes(r.status)||
         (r.amount!==null&&(!Number.isSafeInteger(r.amount)||r.status==='hold')))return []
      return [{...r,store:shop.id,amount:r.amount===null?null:BigInt(r.amount)}]
    })
  })
}
