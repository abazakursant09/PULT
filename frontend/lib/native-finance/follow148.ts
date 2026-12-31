import type {Group85} from './plan85'
import type {Insight} from './types250'
import type {Econ82,Shop82} from './economy82'
import {next87} from './forecast87'
import {formatDriverMoney as rub,roundDriverDivision as round} from './money'
type Mark={sku:string;basis:string;action:string;title:string;period:string}
export type Choice148=Insight & {mark148?:Mark}
const fingerprint=(r:Econ82)=>JSON.stringify([r.sku,r.period,r.pack,r.barcode,r.qty,r.sales,r.net,r.profit,r.cogs,r.extra,r.commission,r.logistics,r.refunds,r.ads])
const key=(s:Shop82,p:string)=>{
  if(!s.costScope||!s.market||!s.id||!p)throw Error('scope')
  return 'choice148:'+JSON.stringify([s.costScope,s.market,s.id,p])
}
const days=(p:string)=>Number(p.slice(-2))
const full=(p:string)=>p.slice(8,10)==='01'&&p.slice(0,7)===p.slice(11,18)&&!!next87(p)
import {write389} from './history389'
export function mark148(d:Pick<Storage,'getItem'|'setItem'>,s:Shop82,m:Mark){
  if(m.period!==s.periods[1])throw Error('period')
  const k=key(s,m.period),items:Mark[]=JSON.parse(d.getItem(k)??'[]')
  if(items.some(x=>x.sku===m.sku))return false
  write389(d,k,JSON.stringify([...items,m]))
  return true
}
export function follow148(groups:Group85[],cards:Choice148[][],disk?:Pick<Storage,'getItem'>){
  const out:Insight[]=[]
  for(const {shop:s,before,current,duplicate} of groups){
    if(!s.costScope||groups.filter(g=>g.shop.id===s.id).length!==1)continue
    const [a,b]=s.periods,now=new Map(current.map(r=>[r.sku,r]))
    if(!duplicate&&full(b))for(const rows of cards)for(const c of rows){
      if(c.store!==s.id||!c.sku||c.status==='hold')continue
      const r=now.get(c.sku)
      if(r&&r.profit!=null&&!r.reason)c.mark148={sku:r.sku,basis:fingerprint(r),period:b,title:c.title,action:c.action}
    }
    if(!disk)continue
    try{
      const saved:Mark[]=JSON.parse(disk.getItem(key(s,a))??'[]')
      if(!Array.isArray(saved)||new Set(saved.map(m=>m.sku)).size!==saved.length)throw Error('duplicate')
      for(const m of saved){
        const x=before.get(m.sku),y=now.get(m.sku)
        const scope={store:s.id,sku:m.sku,amount:null}
        if(duplicate||!x||!y||x.profit==null||y.profit==null||x.reason||y.reason||m.period!==a||
          fingerprint(x)!==m.basis||x.barcode!==y.barcode||x.pack!==y.pack||!full(a)||!full(b)||next87(a)!==b){
          out.push({...scope,status:'hold',title:'Результат не сопоставлен',detail:a+' → '+b,
            action:'Сверьте исходный месяц, SKU, упаковку и полноту затрат.'})
          continue
        }
        const baseline=round(BigInt(x.profit)*BigInt(days(b)),BigInt(days(a)))
        const delta=BigInt(y.profit)-baseline
        out.push({...scope,status:'fact',title:'После решения · '+rub(delta,true),
          detail:m.title+' · '+m.action+'\n'+a+' → '+b+'. Вклад: '+rub(BigInt(x.profit))+' → '+rub(BigInt(y.profit))+
          '. При прежнем темпе за '+days(b)+' дн.: '+rub(baseline)+'. Изменение к темпу: '+rub(delta,true)+
          '. Это сравнение, а не доказанный эффект действия. Источник: '+[...x.refs,...y.refs].join('; '),
          action:'Проверьте, менялись ли цена, наличие, реклама и возвраты одновременно.'})
      }
    }catch{out.push({store:s.id,amount:null,status:'hold',title:'История недоступна',detail:a,action:'Проверьте локальную историю браузера.'})}
  }
  return out
}
