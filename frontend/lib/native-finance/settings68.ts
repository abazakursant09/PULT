import type {PulseShop} from './types'
import type {Saved68} from './input68'
export type Disk68=Pick<Storage,'getItem'|'setItem'>
export const scope68=(shops:PulseShop[])=>shops.length&&shops.every(s=>s.costScope)?
  'cash68:'+JSON.stringify(shops.map(s=>[s.costScope,s.market,s.id,s.periods[1],s.revision]).sort()):null
export const itemKey68=(s:PulseShop,sku:string)=>s.costScope&&sku?
  'item68:'+JSON.stringify([s.costScope,s.market,s.id,s.periods[1],s.revision,sku]):null
export function values68(disk:Disk68|undefined,key:string|null){
  try{
    const arr=JSON.parse(key&&disk?.getItem(key)||'[]')
    if(Array.isArray(arr)&&arr.length===4&&arr.every(v=>typeof v==='string'))return arr as string[]
  }catch{}
  return ['','','','']
}
export function integer68(s:string){
  return /^\d{1,8}$/.test(s)?Number(s):null
}
type StockShop=PulseShop&{insightPeriods?:unknown;signals?:{turnover?:{status:string;balances?:{sku:string;date:string;units:number}[]}}}
export function reported68(shop:StockShop,sku:string){
  const t=shop.signals?.turnover
  if(shop.market==='wildberries'||shop.insightPeriods||t?.status!=='ok')return null
  const rows=t.balances?.filter(r=>r.sku===sku&&r.date===shop.periods[1]?.slice(-10))
  return rows?.length===1&&Number.isSafeInteger(rows[0].units)&&rows[0].units>=0?rows[0].units:null
}
export const savedKey68=(s:PulseShop,p:string)=>'purchase68:'+JSON.stringify([s.costScope,s.id,s.market,p])
export function history68(shops:PulseShop[],disk?:Disk68){
  const result:Saved68[]=[]
  for(const s of shops){
    if(!s.costScope||!s.periods[0])continue
    try{
      const arr=JSON.parse(disk?.getItem(savedKey68(s,s.periods[0]))||'[]')
      if(!Array.isArray(arr))continue
      for(const r of arr){
        if(!r||r.store!==s.id||r.period!==s.periods[0]||typeof r.sku!=='string'||!Number.isSafeInteger(r.units)||r.units<1||
           ![r.cost,r.spend,r.gain].every(v=>typeof v==='string'&&/^\d{1,32}$/.test(v)))continue
        const cost=BigInt(r.cost),spend=BigInt(r.spend),gain=BigInt(r.gain)
        if(cost>0n&&spend===cost*BigInt(r.units)&&gain>0n)result.push({...r,cost,spend,gain})
      }
    }catch{}
  }
  return result
}
