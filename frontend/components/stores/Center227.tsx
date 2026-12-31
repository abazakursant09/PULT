import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'
import {Manage228,type Source228} from './Manage228'

type Plan={source?:never;editor?:Source228['editor'];scope:string;version:string;cycle:string;budget:number;cost:number;gain:number;catalog:{name:string;count:number}[]
  needs:{product:string;unit:string;qty:number;status:string;parts:{market:string;store:string;sku:string;qty:number}[]}[]
  orders:{name:string;goods:number;packing:number;shipping:number;gap:number|null;minimum:number;free:number|null;download:string
    lines:{article:string;product:string;unit:string;qty:number;price:number;goods:number;good:number;ref:string}[]}[]}
const market:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
const money=(v:number)=>formatDriverMoney(BigInt(v))

import type {compute} from './OwnerProfit'
import type {Bridge} from '@/lib/native-finance/home236'
export function Center227({shops,values={},...bridge}:Bridge&{shops:(PulseShop&{center227?:Plan|{hold:string}})[];values?:Record<string,ReturnType<typeof compute>[]>}){
  const p=shops.find(s=>s.center227)?.center227
  if(!p)return null
  const period=shops[0]?.periods?.[1]
  const ready=period&&shops.every(s=>s.periods?.[1]===period&&s.profitBasis?.length&&
    s.profitBasis.length===values[s.id]?.length&&s.profitBasis.every((v,i)=>!v.direct&&values[s.id][i].ready&&values[s.id][i].item===v))
  const total=ready?Number(shops.reduce((sum,s)=>sum+values[s.id].reduce((a,v)=>a+v.after,BigInt(0)),BigInt(0))):null
  return <section data-center227 className={styles.contour+' mb-3 text-sm space-y-2 tabular-nums'}>
    <h2 className="text-xl font-semibold">Единый центр закупок</h2>
    {'hold' in p?<p>{p.hold}</p>:p.editor?<Manage228 key={p.scope+p.version} source={{...p,editor:p.editor}} contribution={total} period={period} {...bridge}/>:<>
      <p>{p.cycle} · общий бюджет {money(p.budget)}</p>
      <p><b>Заказы с доставкой и упаковкой: {money(p.cost)} · остаток {money(p.budget-p.cost)}</b></p>
      <p>Ожидаемый результат при продаже планового объёма: {money(p.gain)}</p>
      {p.needs.map(n=><div key={n.product} className="border-t pt-2">
        <b>{n.product} · нужно {n.qty} {n.unit} · {n.status}</b>
        <p>{n.parts.map(r=>market[r.market]+' '+r.store+' / SKU '+r.sku+': '+r.qty).join(' + ')}</p>
      </div>)}
      <p>Поставщики из прайсов · артикулов: {p.catalog.map(s=>s.name+' — '+s.count).join(' · ')}</p>
      {p.orders.map((o,i)=><div key={o.name} className="border-t pt-2">
        <b>{o.name} · товар {money(o.goods)} · минимум {money(o.minimum)}</b>
        {o.lines.map(l=><p key={l.article}>{l.product} · арт. {l.article}: {l.qty} {l.unit} × {money(l.price)} = {money(l.goods)} · ожидается годных {l.good}</p>)}
        <p>Упаковка {money(o.packing)} · доставка {money(o.shipping)}{o.free!=null&&(' · бесплатно от '+money(o.free))}</p>
        <div className="flex py-2"><a className="decision-tool" download={'purchase-'+(i+1)+'.xlsx'} href={'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'+o.download}>Скачать заказ · {o.name}</a></div>
        <details><summary>Строки прайса</summary>{o.lines.map(l=><p key={l.article}>{l.article}: {l.ref}</p>)}</details>
      </div>)}
      <p>В Excel только товар. Черновики не отправлены поставщикам.</p>
    </>}
  </section>
}
