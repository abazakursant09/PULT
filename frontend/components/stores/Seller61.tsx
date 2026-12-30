import Link from 'next/link'
import {useState} from 'react'
import type {PulseShop} from '@/lib/native-finance/types'
import {marketName} from '@/lib/native-finance/board250'
import {formatDriverMoney as money} from '@/lib/native-finance/money'
import {top61} from '@/lib/native-finance/top61'
import {partial61} from '@/lib/native-finance/partial61'
import {cause61} from '@/lib/native-finance/cause61'
import {step61} from '@/lib/native-finance/step61'
import {needs61} from '@/lib/native-finance/needs61'

function percent(delta:bigint,before:bigint){
  if(before<=0n)return 'без базы в %'
  const n=((delta<0n?-delta:delta)*10000n+before/2n)/before
  return (delta<0n?'−':delta>0n?'+':'')+String(n/100n)+','+String(n%100n).padStart(2,'0')+' %'
}
const period=(text:string)=>text.replace(/(\d{4})-(\d{2})-(\d{2})/g,'$3.$2.$1').replace(/(\.\d{4})\/(?=\d\d\.)/g,'$1–')
export function Seller61({shops}:{shops:PulseShop[]}){
  const rows=top61(shops)
  const [selection,pick]=useState('')
  const [files,showFiles]=useState(false)
  const id=(r:typeof rows[number])=>JSON.stringify([r.store,r.key])
  const active=rows.find(r=>id(r)===selection)??rows[0]
  const shop=shops.find(s=>s.id===active?.store)
  const docs=needs61(shops)
  const label=(s:PulseShop)=>marketName(s.market)+' · '+s.label+(shops.some(p=>p!==s&&p.label===s.label&&p.market===s.market)?' · '+s.id:'')
  const advice=shop&&active?step61(shop,active.key):null
  const partial=partial61({shops,entries:[],snapshot:null,goal:null})
  return <section className="seller61" data-seller61>
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h2 className="text-xl font-semibold">{files?'Что добавить для расчёта':'Что изменилось в расходах'}</h2>
      <button className="decision-tool" data-files61 aria-expanded={files} onClick={()=>showFiles(!files)}>
        {files?'К изменениям':docs.length?'Проверить комплект · '+docs.length:'Проверить комплект'}
      </button>
    </div>
    {files?<div data-docs61>
      {!docs.length&&<p>Пропусков в проверенных формах не найдено. Это не подтверждает полноту расходов.</p>}
      {shops.map(s=>{
        const list=docs.filter(d=>d.store===s.id)
        if(!list.length)return null
        return <section key={s.id} className="s61docs">
          <div className="flex justify-between gap-2 flex-wrap"><b>{label(s)}</b>
            <Link className="underline" href={'/dashboard/stores/'+encodeURIComponent(s.id)+'/import'}>К загрузке XLSX →</Link>
          </div>
          {list.map((d,i)=><div key={i} data-need61 className="s61doc"><b>{d.document}</b><span>{period(d.period)}</span><span>{d.reason}</span></div>)}
        </section>
      })}
      <p className="s61hint">Себестоимость можно указать по желанию. Без неё показываем только подтверждённые начисления и расходы.</p>
    </div>:active&&shop&&advice?<div className="s61grid">
      <div>
        {rows.map(r=>{
          const s=shops.find(v=>v.id===r.store)
          if(!s)return null
          return <button type="button" data-change61 key={id(r)} data-store={s.id} data-kind={r.key} className="s61item" aria-pressed={r===active} onClick={()=>pick(id(r))}>
            <span><b>{r.title}</b><small>{label(s)}</small></span>
            <span className="text-right"><b>{money(r.delta,true)}</b><small>{percent(r.delta,r.before)}</small></span>
          </button>
        })}
      </div>
      <article data-focus61 key={id(active)} aria-live="polite">
        <div className="s61hint">{label(shop)} · {active.title}</div>
        <div className="text-xl font-semibold">{money(active.before)} → {money(active.after)}</div>
        <div className="s61hint">{period(active.period)}</div>
        <p>{cause61(shop,active.key)}</p>
        <h3>Что проверить первым</h3><p>{advice.action.split(' Источник: ')[0]}</p>
        <h3>Как оценить результат</h3><p>{period(advice.criterion)}</p>
        {partial.filter(l=>l.store===shop.id&&l.status==='fact'&&l.amount!=null).map(l=>
          <p key={l.store}><b>{l.title}: {money(l.amount!,true)}</b> · изменение расходов, не прибыли</p>)}
        <details data-proof61><summary>Строки XLSX и расчёт</summary>
          <p>{active.ref}</p>
          {partial.filter(l=>l.store===shop.id).map((l,i)=><p key={i}><b>{l.title}</b> {period(l.detail)}</p>)}
        </details>
      </article>
    </div>:<p>Нет сопоставимых изменений расходов. Проверьте комплект и периоды отчётов.</p>}
  </section>
}
