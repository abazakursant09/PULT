'use client'
import Link from 'next/link'
import {useCallback,useEffect,useState} from 'react'
import {Portfolio} from './Portfolio'
import {DecisionPrint} from './DecisionPrint'
import {SupportDraft} from './SupportDraft'
import {DeepPanel,useDeep,Shared,StoreEconomy} from './DeepReport'
import {DecisionMenu,DecisionSection,titles} from './DecisionSections'
import {Assortment} from './Assortment'
import {SharedBuy207} from './SharedBuy207'
import {Losses218} from './Losses218'
import {Returns219} from './Returns219'
import {Purchase225} from './Purchase225'
import {Center227} from './Center227'
import {Home236} from './Home236'
import type {Snapshot} from '@/lib/native-finance/home236'
import {stock} from '@/lib/native-finance/stock236'
import type {compute} from './OwnerProfit'
import {OwnerProfit} from './OwnerProfit'
import type {PulseLine,PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

const money=(n:number,signed=false)=>formatDriverMoney(BigInt(n),signed)
const date=(s:string)=>s.split('/').map(d=>d.split('-').reverse().join('.')).join(' – ')
const names:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
function Evidence({line}:{line:PulseLine}){
  return <details className="mt-3 text-sm">
    <summary className="cursor-pointer">{line.title} · {line.points.length?'Динамика и источник':'Проверить сопоставимость'}</summary>
    {line.basis[0]==='matched'&&<p>Первые {line.basis[1]} дн. каждого периода.</p>}
    {!line.points.length&&<p>Нет смежных равных интервалов. Не оцениваем рост.</p>}
    {line.points.map(p=><p key={p.period}>{date(p.period)} · {money(p.before)} → {money(p.after)} ({money(p.after-p.before,true)})</p>)}
    <p>{line.ref}</p>
  </details>
}
export function matches(shops:PulseShop[]){
  const groups=new Map<string,{market:string;sku:string;unit:string}[]>()
  for(const s of shops)for(const item of s.profitBasis??[]){
    const ref=item.assortment?.supplierSku
    if(ref?.trim())groups.set(ref,[...groups.get(ref)??[],{market:s.market,sku:item.sku,unit:item.unit}])
  }
  return [...groups].filter(([,g])=>new Set(g.map(v=>v.market)).size>1).map(([ref,g])=>({
    ref,g,ok:new Set(g.map(v=>v.unit)).size===1&&new Set(g.map(v=>v.market)).size===g.length
  }))
}
const need:Record<string,string>={
  wildberries:'Нужны недельные сводки и детализации WB с номерами отчётов и связью возвратов с продажами.',
  ozon:'Проверьте начисления Ozon: нужны SKU, количество, тип операции и связь возврата с продажей.',
  yandex:'Сверьте отчёты ЯМ по заказам, платежам и стоимости услуг по строкам заказов.'
}
export function PulseHome({shops}:{shops:PulseShop[]}){
  const [tab,setTab]=useState(0)
  const [snapshot,publish]=useState<Snapshot|null>(null)
  useEffect(()=>{
    const saved=window.history.state?.pulseTab
    if(Number.isInteger(saved)&&saved>=0&&saved<titles.length)setTab(saved)
  },[])
  const go=(n:number)=>{
    setTab(n)
    window.history.replaceState({...window.history.state,pulseTab:n},'')
    window.scrollTo(0,0)
    requestAnimationFrame(()=>document.querySelector<HTMLElement>('#owner-pulse h1')?.focus({preventScroll:true}))
  }
  const links=matches(shops)
  const [values,update]=useState<Record<string,ReturnType<typeof compute>[]>>({})
  const deep=useDeep(shops,values)
  const inventory=stock(shops,values)
  const stamp=JSON.stringify(shops.map(s=>[s.costScope,s.id,s.revision]))
  const notify=useCallback((id:string,rows:ReturnType<typeof compute>[])=>update(old=>({...old,[id]:rows})),[])
  return <section id="owner-pulse" aria-label="Сохранённые показатели XLSX">
    <DecisionMenu tab={tab} go={go}/>
    <header className={styles.sectionHead}>
      <h1 tabIndex={-1} className="text-3xl font-semibold">{titles[tab]}</h1>
      <div className="flex flex-wrap gap-2">
        <Link className="decision-tool" href="/dashboard/import">Загрузить XLSX</Link>
        {tab!==5&&<button className="decision-tool" onClick={()=>go(5)}>Сверка начислений</button>}
        <DecisionPrint shops={shops} values={values} deep={deep}/>
      </div>
    </header>
    {tab===0&&<Home236 shops={shops} values={values} go={go} inventory={inventory} snapshot={snapshot?.stamp===stamp?snapshot:null}/>}
    <Shared deep={deep} tab={tab}/>
    {tab===4&&<><Returns219 shops={shops}/><Losses218 shops={shops} go={go}/></>}
    <div hidden={tab!==3}>
    <Center227 shops={shops} values={values} stamp={stamp} publish={publish} inventory={inventory.amount}/>
    <Purchase225 shops={shops}/>
    {!shops.some(s=>'center227' in s)&&<>
      <SharedBuy207 shops={shops}/>
      {!shops.some(s=>s.profitBasis?.some(i=>i.assortment))&&<p>Нет данных для расчёта закупки. Проверьте остатки, историю спроса и условия поставщика по SKU.</p>}
    </>}
    <Assortment key={JSON.stringify(shops.map(s=>[s.costScope,s.revision]))} shops={shops} values={values}/>
    </div>
    <div hidden={tab!==0}><details className="mb-3"><summary>Общий результат и расходы собственника</summary>
    <p className={styles.caption}>Доступно для сверенных товаров с указанной себестоимостью за совпадающие периоды.</p>
    <Portfolio shops={shops} values={values}/></details></div>
    <div hidden={tab!==6}>
    {shops.length>1&&<details className="text-sm mb-3"><summary className="cursor-pointer">Один товар на разных площадках · связей: {links.filter(v=>v.ok).length}</summary>
      <p>Сравниваем только по общему коду поставщика и единице товара. Совпадения названий недостаточно.</p>
      {links.map(({ref,g,ok})=><p key={ref}>{ref} · {ok?g.map(v=>names[v.market]+' '+v.sku).join(' ↔ '):'Проверьте единицы или несколько карточек площадки. Объединение остановлено.'}</p>)}
    </details>}
    </div>
    {shops.map(shop=>{
      const extended=deep.reports.find(r=>r.shop===shop)
      const first=shop.lines[0]
      const delivery=first?.key==='delivery'
      const namesByArea={ads:'Результат рекламы',price:'Результат акции',stock:'Денежный поток партии',returns:'Затраты на возвраты'}
      return <div key={shop.id} id={'shop-'+shop.id} tabIndex={-1} style={{scrollMarginTop:72}} className={styles.contour+' mb-3'} data-market={shop.market}>
        <div className="flex flex-wrap justify-between gap-2">
          <b>{names[shop.market]} · {shop.label}</b>
          <span className="text-sm">{shop.periods.map(date).join(' → ')}</span>
        </div>
        {extended&&<DeepPanel key={extended.key} deep={deep} report={extended} tab={tab}/>}
        <StoreEconomy shop={shop} deep={deep} tab={tab}/>
        {tab===5&&<SupportDraft key={JSON.stringify([shop.costScope,shop.id,shop.revision])} shop={shop} market={names[shop.market]}/>}
        <DecisionSection rows={values[shop.id]??[]} shop={shop} tab={tab} go={n=>{
          go(n)
          requestAnimationFrame(()=>{
            const target=document.getElementById('shop-'+shop.id)
            target?.focus({preventScroll:true})
            target?.scrollIntoView({block:'start'})
          })
        }}/>
        {tab===4&&Object.entries(shop.suggestions).map(([k,v])=><p key={k}>{namesByArea[k as keyof typeof namesByArea]} · до прежнего уровня {money(v.target)}. Ухудшение подряд: {v.times}.</p>)}
        <div hidden={tab!==1&&tab!==5&&!(tab===0&&!shop.profitBasis?.length)}>
        {first&&(tab===1||tab===5)&&<b>Весь магазин · по отчёту</b>}
        {first&&<><h3 className="text-xl font-semibold mt-3">{first.title} · {money(first.before)} → {money(first.after)}
          {first.points.length>0&&' ('+money(first.after-first.before,true)+(first.before>0?' · '+((first.after-first.before)/first.before).toLocaleString('ru-RU',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'}):'')+')'}</h3>
        {first.basis[0]==='matched'&&<p>Сравнение за первые {first.basis[1]} дн.</p>}
        {first.benchmark!==undefined?<><p className="mt-2">{first.times>1?'Рост подряд: '+first.times+'. ':''}
          {delivery?'Сверьте число начислений, стоимость доставки и возвраты.':'Сверьте расход с выкупами после возвратов, прежде чем менять бюджет.'}</p>
          <p>Прежний уровень: {money(first.before)} за такой же период. Разница {money(first.benchmark)} — не прогноз прибыли.</p></>:
          <p>{first.points.length?'Рост расходов не выявлен в сопоставимых строках.':'Проверьте длительность периодов до изменения бюджета.'}</p>}</>}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
          <span className="text-sm">Сравнений в истории: {shop.count}</span>
          <Link className="underline" href={'/dashboard/stores/'+encodeURIComponent(shop.id)+'/import'}>Открыть отчёты магазина →</Link>
        </div>
        {shop.lines.map(line=><Evidence key={line.key} line={line}/>)}
        </div>
        <div hidden={tab!==7&&!(tab===0&&shop.profitBasis?.length)}>
        {shop.profitBasis?.length?<OwnerProfit compact={tab===0} key={shop.costScope+':'+shop.revision} items={shop.profitBasis} shop={shop} notify={notify}/>:<p className="text-sm mt-3">Для вклада по товарам нужна сверка продаж, возвратов и расходов по SKU за оба периода. {need[shop.market]} Если расходы не связаны с товарами, полной прибыли по SKU нет.</p>}
        </div>
        {tab===5&&!!shop.partial?.rows.length&&<details className="mt-3 text-sm">
          <summary className="cursor-pointer">Из XLSX · {shop.partial.period} · до 20 SKU, не прибыль</summary>
          {shop.partial.rows.map(row=><p key={row.sku}>{row.sku} · {row.realizationLabel}: {row.realization}. {row.missing.join(' ')}</p>)}
        </details>}
      </div>
    })}
    <p className="text-sm my-4">По сохранённым XLSX. Суммы за разные периоды не складываются.</p>
  </section>
}
