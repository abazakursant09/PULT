import {margin66,type Product66} from './margin66'
import {advice66} from './advice66'
import {read66} from './cost66'
import {formatDriverMoney as rub} from './money'
import type {PulseShop} from './types'
import type {Insight} from './types250'

export function products66(shops:PulseShop[],disk?:Pick<Storage,'getItem'|'setItem'>):Insight[]{
  const rows:Insight[]=[]
  for(const shop of shops){
    const items=(shop as PulseShop & {items66?:Product66[]}).items66??[]
    const seen=new Set<string>(),duplicate=new Set<string>()
    for(const row of items){
      if(seen.has(row.sku))duplicate.add(row.sku)
      seen.add(row.sku)
    }
    for(const item of items){
      if(!item.sku.trim()||duplicate.has(item.sku)||item.period!==shop.periods[1])continue
      const cost=disk?read66(disk,shop,item.sku):null
      const [result,...limits]=margin66(shop,{...item,refs:[]},cost)
      const [advice]=advice66(shop,item,cost)
      const [floor,extra]=limits
      const detail=result.detail.replace('.. ','. ')+(floor?.amount!=null&&extra?.amount!=null?
        '\nПорог цены: '+rub(floor.amount)+' за штуку при том же объёме и неизменных расходах.'+
        '\nЗапас на весь объём: '+rub(extra.amount)+'. Налоги и постоянные расходы не учтены.':
        floor?' '+floor.detail:'')
      const refs=[...new Set(item.refs)].join('; ')
      const action=advice.status==='fact'&&limits.every(r=>r.status==='model')?advice.action:
        limits.find(r=>r.status==='hold')?.action??result.action
      rows.push({...result,detail:detail+(refs?' Источник: '+refs:''),action})
    }
  }
  return rows
}
