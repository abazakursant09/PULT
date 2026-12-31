import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

type Row={status:'open'|'closed'|'hold'|'review';label:string;sku?:string;amount?:number;outstanding?:number;paid?:number;loss?:number;reason:string;refs:string[]}
type Shop=PulseShop&{losses218?:{items:Row[];error?:string;omitted?:number};receipts216?:{batch:string;sku:string;refs?:string[];recovery217?:{state:string;outstanding?:number;reason?:string}}[]}
const market:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
const money=(n:number)=>formatDriverMoney(BigInt(n))
const rank={open:0,hold:1,review:2,closed:3}
const status={open:'Осталось проверить',hold:'Нужна сверка',review:'Строка отчёта',closed:'Покрыто'}

export function Losses218({shops,go}:{shops:Shop[];go:(tab:number)=>void}){
  const rows=shops.flatMap(shop=>{
    const name=market[shop.market]+' · '+shop.label
    const list=shop.losses218
    const entries=(list?.items??[]).map(r=>({name,r,receipt:false}))
    if(list?.error)entries.push({name,receipt:false,r:{status:'hold',label:'Проверка отчёта',refs:[],reason:list.error}})
    for(const lot of shop.receipts216??[]){
      const c=lot.recovery217
      if(!c||c.state==='closed')continue
      entries.push({name,receipt:true,r:{status:c.state==='open'?'open':'hold',sku:lot.sku,
        label:'Недостача · партия '+lot.batch,outstanding:c.outstanding,refs:lot.refs??[],
        reason:c.reason??'Сверьте приёмку, возврат товара и компенсацию. В «Ассортименте» доступна проверка партии.'}})
    }
    return entries
  }).sort((a,b)=>rank[a.r.status]-rank[b.r.status]||(b.r.outstanding??b.r.amount??0)-(a.r.outstanding??a.r.amount??0))
  if(!rows.length)return null
  const omitted=shops.reduce((n,s)=>n+(s.losses218?.omitted??0),0)
  return <section data-losses218 className={styles.contour+' mb-3 text-sm space-y-2 tabular-nums'}>
    <h2 className="text-xl font-semibold">Потери и возмещения</h2>
    <p>Сначала проверьте непокрытые расходы. Суммы отдельных строк не прибавляем к недостачам: это может быть одна операция.</p>
    {rows.map(({name,r,receipt},i)=><details key={JSON.stringify([name,r.label,r.refs,i])} open={i===0} className="border-t pt-2">
      <summary>{name} · {r.label}{r.sku?' · SKU '+r.sku:''} · <b>{status[r.status]}{r.outstanding!=null?' '+money(r.outstanding):r.amount!=null?' на '+money(r.amount):''}</b></summary>
      {r.loss!=null&&r.paid!=null&&<p>Списание {money(r.loss)} · возмещение за вычетом сторно {money(r.paid)}</p>}
      <p>{r.reason}</p>
      <p>{r.refs.join(' · ')}</p>
      {receipt&&<button type="button" className="decision-tool" onClick={()=>go(3)}>К проверке поставок</button>}
    </details>)}
    {!!omitted&&<p>Ещё записей за пределами списка: {omitted}.</p>}
  </section>
}
