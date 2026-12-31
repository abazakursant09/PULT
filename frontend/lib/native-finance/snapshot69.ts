import type {PulseShop} from './types'
import {fill69} from './fill69'
type Snapshot={stock:number;incoming:number|null;date:string;refs:string[]}
type Shop=PulseShop&{items66?:{sku:string;period:string;snapshot69?:Snapshot}[]}
export function snapshot69(shop:Shop,sku:string){
  const base=fill69(shop,sku)
  const found=shop.items66?.filter(i=>i.sku===sku&&i.period===shop.periods[1])
  const snap=found?.length===1?found[0].snapshot69:null
  if(!snap||snap.date!==shop.periods[1].slice(-10)||!snap.refs.length)return base
  function use(source:number|null,other:number|null){
    if(source===null)return other
    return Number.isSafeInteger(source)&&source>=0&&(other===null||other===source)?source:null
  }
  return {stock:use(snap.stock,base.stock),incoming:use(snap.incoming,base.incoming),days:base.days,
    refs:[...new Set([...snap.refs,...base.refs])]}
}
