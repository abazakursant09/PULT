import {useState} from 'react'
import {createPortal,flushSync} from 'react-dom'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import type {PulseShop} from '@/lib/native-finance/types'
import {queue,type Result} from '@/lib/native-finance/director'
import type {Deep} from './DeepReport'
import {market} from '@/lib/native-finance/equal'
import {sourceGuide} from '@/lib/native-finance/sourceGuide'
import {itemReview} from './ItemReview'

type Values=Record<string,Result[]>
export function DecisionPrint({shops,values,deep}:{shops:PulseShop[];values:Values;deep:Deep}){
  const [mode,choose]=useState('')
  function print(key:string){
    flushSync(()=>choose(key))
    window.addEventListener('afterprint',()=>choose(''),{once:true})
    window.print()
  }
  return <>
    <button className="decision-tool" onClick={()=>print('brief')}>Краткий PDF</button>
    <button className="decision-tool" onClick={()=>print('full')}>Подробный PDF</button>
    {mode&&createPortal(<div id="decision-print">
      {shops.map(shop=>{
        const rows=(values[shop.id]??[]).filter(r=>shop.profitBasis?.includes(r.item))
        const ready=!!rows.length&&rows.length===shop.profitBasis?.length&&rows.every(r=>r.ready)
        const sum=(k:'before'|'after')=>rows.reduce((n,r)=>n+r[k],BigInt(0))
        const entries=ready?queue(rows).entries:[]
        const analysis=deep.reports.find(r=>r.shop===shop)
        const guide=sourceGuide(shop)
        const detail=itemReview(shop,deep.prices)
        const top=analysis?.sections.find(s=>s.name==='Что проверить без повторов')
        return <article key={shop.id}>
          <header>ПУЛЬТ　 /　 ЦЕНТР РЕШЕНИЙ　 /　 {mode==='brief'?'ИТОГИ':'ПОДРОБНЫЙ ОТЧЁТ'}</header>
          <h1>{{wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}[shop.market]??shop.market} · {shop.label}</h1>
          <p>{shop.periods.map(p=>p.split('/').map(d=>d.split('-').reverse().join('.')).join(' – ')).join(' → ')}</p>
          {ready?<><h2>Вклад после себестоимости</h2><strong>{rub(sum('after'))}　 /　 {rub(sum('after')-sum('before'),true)} за период</strong>
          <p>До налогов и общих расходов. {rows.some(r=>r.item.direct)?'Только видимые начисления, полнота не подтверждена.':''}</p></>:detail.products.length?<p>По связанным операциям. Не является чистой прибылью магазина.</p>:<p>Для вклада нужны связанные продажи, расходы и себестоимость каждого товара.</p>}
          <h2>Что проверить первым</h2>
          {guide.effects.map(l=><p key={l}>{l}</p>)}
          {guide.coverage.map((l,i)=><div key={i}>{l}</div>)}
          {detail.products.map(p=><div key={p.key}><b>{p.text}</b></div>)}
          {detail.notes.map(t=><div key={t}>{t}</div>)}
          {entries.slice(0,3).map(({row,report})=><p key={row.item.sku}><b>{row.item.sku} · {rub(row.after)}</b> — {report.stop?'Приостановите повторную закупку. ':''}{report.best?report.best.title+' · ориентир '+rub(report.best.gain,true):report.driver?report.driver[0]+' '+rub(report.driver[1],true):'Проверить порог цены'}</p>)}
          {!entries.length&&!top&&<p>{deep.board.tasks.find(t=>t.shop===shop)?.label??'Нет подтверждённых приоритетов по SKU.'}</p>}
          {!rows.length&&guide.missing.length>0&&<><h2>Для расчёта по товарам</h2>{guide.missing.map((s,i)=><div key={i}>{s}</div>)}</>}
          {mode==='full'&&guide.rows.length>0&&<><h2>По строкам XLSX · не прибыль</h2>{guide.rows.map((s,i)=><p key={i} style={{fontSize:'9pt'}}>{s}</p>)}</>}
          {mode==='full'&&<><h2>Комплект XLSX</h2>{guide.checklist.map(s=><div key={s}>{s}</div>)}<div>{guide.path}</div></>}
          {top&&<p>По начислениям: {top.lines[0]}. Не складывать с эффектом по вкладу.</p>}
          {!!shop.lines.length&&<><h2>Показатели отчёта магазина</h2>
          {shop.lines.map(l=><p key={l.key}>{l.title} · {rub(BigInt(l.before))} → {rub(BigInt(l.after))} {l.points.length?'('+rub(BigInt(l.after)-BigInt(l.before),true)+')':'· без оценки роста'}</p>)}</>}
          {mode==='full'&&!rows.length&&shop.lines.length>0&&<>
            <h2>Проверка по отчётам</h2>
            {shop.lines.map(l=><div key={l.key}>
              <p><b>{l.title}</b> · {l.key==='delivery'?'Сравните число начислений, стоимость доставки и возвраты.':'Сопоставьте расход с выкупами после возвратов.'}</p>
              {l.ref&&<p>{l.ref}</p>}
            </div>)}
          </>}
          {mode==='full'&&rows.length>0&&<>
            <h2>Что изменили товары</h2>
            <table><thead><tr><th>Товар</th><th>Ранее</th><th>Сейчас</th><th>Изменение</th></tr></thead>
            <tbody>{rows.map(r=><tr key={r.item.sku}><td>{r.item.sku}</td>{r.ready?<><td>{rub(r.before)}</td><td>{rub(r.after)}</td><td>{rub(r.after-r.before,true)}</td></>:<td colSpan={3}>Нужна себестоимость</td>}</tr>)}</tbody></table>
            <h2>Причины изменения вклада</h2>
            {rows.filter(r=>r.ready).map(r=><p key={r.item.sku}><b>{r.item.sku}</b> · {Object.entries(r.factors).filter(([,v])=>v!==BigInt(0)).map(([k,v])=>k+' '+rub(v,true)).join(' · ')||'Без изменений'}</p>)}
            <h2>Сверка расходов по связанным SKU</h2>
            {(['delivery','ads','other'] as const).map((key,i)=>{
              const totals=[0,1].map(j=>rows.reduce((s,r)=>s+BigInt(r.item.pair[j][key]),BigInt(0)))
              return <p key={key}>{['Логистика','Реклама','Прочие расходы'][i]} · {rub(totals[0])} → {rub(totals[1])}</p>
            })}
            <p>Не складывайте со сводкой магазина. {shop.lines.map(l=>l.ref).join(' · ')}</p>
          </>}
          <footer>Ориентиры не гарантируют экономию. Разные периоды не суммируются.</footer>
          {mode==='full'&&deep.board.byStore.filter(v=>v.shop===shop&&v.complete).map(v=><div key={shop.id} style={{breakBefore:'page',fontSize:'9.5pt'}}>
            <header>ПУЛЬТ / {market(shop)} · {shop.label}</header>
            <p>{shop.periods.join(' → ')}</p>
            {v.sections.map(s=><div key={s.name}><h2 style={{fontSize:'11pt',margin:'3mm 0 1mm'}}>{s.name}</h2>
              {s.lines.map((l,i)=><div key={i}>{l}</div>)}</div>)}
            <h2>Очередь проверок · суммы не складывать</h2>
            {deep.board.tasks.filter(t=>t.shop===shop).slice(0,3).map(t=><div key={t.id}>{t.title} · {rub(t.amount)} · {t.label}</div>)}
            {shop===shops[shops.length-1]&&<><h2>Вклад на единицу · сравнение площадок</h2>
              {deep.board.compare.length?deep.board.compare.map(l=><div key={l}>{l}</div>):'Нет сопоставимых товаров за один период.'}</>}
          </div>)}
          {mode==='full'&&analysis&&analysis.sections.length>0&&<div style={{breakBefore:'page'}}>
            <header>ПУЛЬТ　 /　 ПРИЛОЖЕНИЕ　 /　 OZON · {shop.label}</header>
            <p>{shop.periods.join(' → ')} · Сопоставимые дни. Сценарии альтернативны.</p>
            {analysis.sections.map(s=><div key={s.name}>
               {s.name==='Недобор при текущем количестве'&&<header style={{breakBefore:'page'}}>ПУЛЬТ　 /　 ТОВАРЫ И СЦЕНАРИИ　 /　 OZON · {shop.label}</header>}
               <h2>{s.name}</h2>
               {s.lines.map((line,i)=><p key={i}>{line}</p>)}
            </div>)}
          </div>}
        </article>
      })}
    </div>,document.body)}
  </>
}
