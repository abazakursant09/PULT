import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal,flushSync} from 'react-dom'
import {board250,csv250,levels,marketName} from '@/lib/native-finance/board250'
import {remember} from '@/lib/native-finance/journal241'
import {priority351} from '@/lib/native-finance/decision351'
import {tasks500} from '@/lib/native-finance/owner500'
import {excluded481,taskKey481} from '@/lib/native-finance/queue481'
import {routeTargets486} from '@/lib/native-finance/route486'
import type {Insight} from '@/lib/native-finance/types250'
import {guide361} from '@/lib/native-finance/guide361'
import {filter366} from '@/lib/native-finance/filter366'
import {formatDriverMoney as money,skuUnitPrice} from '@/lib/native-finance/money'
import type {digest,Snapshot} from '@/lib/native-finance/home236'
import type {Row236} from '@/lib/native-finance/types236'

type Props={summary:ReturnType<typeof digest>;snapshot:Snapshot|null;values:Record<string,Row236[]>}
function Draft470({text}:{text:string}){
  const [result,setResult]=useState('')
  async function copy(){
    try{
      await navigator.clipboard.writeText(text)
      setResult('Текст скопирован. Ничего не отправлено.')
    }catch{setResult('Скопируйте текст вручную. Ничего не отправлено.')}
  }
  return <>
    <button className="decision-tool" onClick={copy}>Скопировать черновик</button>
    <span role="status">{result}</span>
  </>
}
export function Board250(props:Props){
  const [open,setOpen]=useState(false)
  return <details data-board250 onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Решения собственника · история и план</summary>
    {open&&<Review {...props}/>}
  </details>
}
function Review({summary,snapshot,values}:Props){
  const [goal,setGoal]=useState('')
  const [note,setNote]=useState('')
  const [version,refresh]=useState(0)
  const [printing,print]=useState(false)
  const [selected,select]=useState('')
  const [expanded,expand]=useState(false)
  useEffect(()=>{
    const update=()=>refresh(n=>n+1)
    window.addEventListener('history241',update)
    window.addEventListener('storage',update)
    return ()=>{window.removeEventListener('history241',update);window.removeEventListener('storage',update)}
  },[])
  const target=skuUnitPrice(goal)
  let disk:Storage|undefined
  try{disk=window.localStorage}catch{}
  const {entries,lines}=useMemo(()=>board250(summary,values,snapshot,target,disk),[summary,values,snapshot,target,disk,version])
  const groups=[...new Set(lines.map(l=>l.group!))]
  const nav=guide361(lines)
  const primary=['Разбор','План','Архив','История'].filter(g=>groups.includes(g))
  const active=groups.includes(selected)?selected:groups.includes('Данные')?'Данные':
    entries.some(e=>e.outcomes.length)?'История':primary[0]??groups[0]
  const [query,search]=useState('')
  const [topic,setTopic]=useState('')
  const [store,setStore]=useState('')
  const [origin,setOrigin]=useState<{line:Insight;lines:Insight[]}|null>(null)
  const exact=origin?.lines===lines?origin.line:null
  const evidence=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(exact)evidence.current?.focus()},[exact])
  const detailed=active==='Разбор'||active==='План'
  const subset=lines.filter(l=>l.group===active)
  const topics=detailed?[...new Set(subset.map(l=>l.title.split(' · ')[0]))]:[]
  const stores=[...new Set(lines.flatMap(l=>(l.group==='Разбор'||l.group==='План')&&l.store?[l.store]:[]))]
  const filterTopic=topics.includes(topic)?topic:''
  const filterStore=detailed?store:''
  const visible=exact?[exact]:filter366(subset.filter(l=>(!filterStore||l.store===filterStore)&&(!filterTopic||l.title.split(' · ')[0]===filterTopic)),query)
  const filtered=!!(exact||query||filterTopic||filterStore)
  const [page,go]=useState(0)
  useEffect(()=>go(0),[active,query,filterTopic,filterStore,expanded,lines,exact])
  const size=expanded?24:6
  const last=Math.max(0,Math.ceil(visible.length/size)-1)
  const current=Math.min(page,last)
  const offset=current*size
  function changeSection(g:string,reset=false){
    select(g);setTopic('');setOrigin(null);expand(false)
    if(reset||!detailed||(g!=='Разбор'&&g!=='План')){setStore('');search('')}
  }
  function openSource(line:Insight){
    changeSection(line.group!,true)
    setStore(line.store??'')
    search(line.sku?'"'+line.sku+'"':'')
    setOrigin({line,lines})
  }
  const audit=useMemo(()=>summary.reports.flatMap(r=>(r.conflicts??[]).flatMap(c=>c.amount===null?[]:[{
    store:marketName(r.shop.market)+' · '+r.shop.label,
    title:c.title+' · расхождение',amount:BigInt(c.amount),action:c.detail
  }])).sort((a,b)=>Number(b.amount-a.amount)).at(0),[summary])
  const {checks,steps,first}=useMemo(()=>{
    const tasks=tasks500(lines)
    const checks=tasks.checks
    const first=checks[0]??priority351(lines.filter(l=>!excluded481(l))).at(0)
      ??lines.find(l=>l.group==='Данные'&&!excluded481(l))
    const targets=new Map(routeTargets486(lines).map(t=>[t.step.store,t]))
    const used=new Set(checks.map(taskKey481))
    if(first&&!audit)used.add(taskKey481(first))
    const steps=tasks.steps.flatMap(step=>{
      const target=targets.get(step.store)
      if(!target||target.step.detail!==step.detail)return []
      const key=taskKey481(target.source)
      if(used.has(key))return []
      used.add(key)
      return [target]
    })
    return {checks,steps,first}
  },[lines,audit])
  const queued=audit?checks:checks.slice(1)
  function save(){
    if(!disk)return setNote('Хранилище браузера недоступно.')
    let count=0
    for(const {shop,row} of entries)try{if(remember(disk,shop,row))count++}catch{}
    setNote('Сохранено товаров по всем магазинам: '+count+' из '+entries.length+'. Повторы не прибавляются.')
    refresh(n=>n+1)
  }
  function download(){
    const url=URL.createObjectURL(new Blob([csv250(lines)],{type:'text/csv;charset=utf-8'}))
    const a=document.createElement('a')
    a.href=url;a.download='decisions.csv';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),2000)
  }
  function pdf(){
    flushSync(()=>print(true))
    window.addEventListener('afterprint',()=>print(false),{once:true})
    window.print()
  }
  return <div className="space-y-3 py-3" data-review250>
    {audit&&!filtered&&<div className="space-y-1 border-l-2 pl-3" data-first259>
      <p>Проверьте сначала · {audit.store}</p>
      <b>{audit.title} · {money(audit.amount)}</b>
      <details><summary className="cursor-pointer">Открыть основание</summary><p>{audit.action}</p></details>
    </div>}
    {!audit&&first&&!filtered&&<div className="space-y-1 border-l-2 pl-3" data-first259>
      <p>Проверьте сначала · {[first.store,first.sku].filter(Boolean).join(' · ')}</p>
      <b>{first.title}{first.amount!==null?' · '+money(first.amount):''}</b>
      <p>{first.action}</p>
      <button className="decision-tool" onClick={()=>openSource(first)}>Открыть расчёт</button>
    </div>}
    {!filtered&&(queued.length>0||steps.length>0)&&<details data-tasks500 className="space-y-2">
      <summary className="cursor-pointer font-medium">Очередь действий · проверок: {queued.length}</summary>
      <p>Суммы показывают масштаб проверки. Не складывайте их и не считайте гарантированной экономией.</p>
      {queued.map((l,i)=><div key={i} className="border-t pt-2 space-y-1">
        <p>{i+1}. {[l.store,l.sku].filter(Boolean).join(' · ')}</p>
        <b>{l.title}{l.amount===null?'':' · '+money(l.amount)}</b>
        <p>{l.action}</p>
        <button className="decision-tool" onClick={()=>openSource(l)}>Открыть основание</button>
      </div>)}
      {steps.length>0&&<b>Дальше по магазинам</b>}
      {steps.map(({step:l,source},i)=><div key={i} className="border-t pt-2">
        <p>{[l.store,l.sku,l.title].filter(Boolean).join(' · ')}</p>
        <p>{l.action}</p>
        <button className="decision-tool" onClick={()=>openSource(source)}>Открыть основание</button>
      </div>)}
    </details>}
    <div className="flex flex-wrap gap-2 items-center">
      <label>Цель по прибыли, ₽ <input className="w-32 rounded bg-transparent border px-2 py-1" placeholder="Не задана" inputMode="decimal" value={goal} onChange={e=>setGoal(e.target.value)}/></label>
      <button className="decision-tool" onClick={download}>Выгрузить решения в CSV</button>
      <button className="decision-tool" onClick={pdf}>PDF решений</button>
    </div>
    {goal&&target===null&&<p>Проверьте сумму цели в рублях.</p>}
    <div className="flex flex-wrap items-center gap-2" data-guide361>
      {primary.map(g=><button key={g} className="decision-tool" style={active===g?{borderColor:'currentColor',fontWeight:700}:undefined} aria-pressed={active===g} onClick={()=>changeSection(g)}>{g}</button>)}
      {groups.length>primary.length&&<select className="decision-tool max-w-full" aria-label="Остальные разделы" value={primary.includes(active)?'':active} onChange={e=>changeSection(e.target.value)}>
        <option value="" disabled>Ещё разделы</option>
        {nav.map(n=>n.groups.some(g=>!primary.includes(g))&&<optgroup key={n.label} label={n.label}>{n.groups.filter(g=>!primary.includes(g)).map(g=><option key={g}>{g}</option>)}</optgroup>)}
      </select>}
    </div>
    <div className="flex flex-wrap items-center gap-3"><b>{active} · {visible.length}</b>
      <input className="rounded bg-transparent border px-2 py-1" type="search" aria-label="Поиск по решениям" placeholder="Магазин, SKU или тема" value={query} onChange={e=>{setOrigin(null);search(e.target.value)}}/>
      {detailed&&<><select aria-label="Тема решения" className="decision-tool max-w-full" value={filterTopic} onChange={e=>{setOrigin(null);setTopic(e.target.value)}}>
        <option value="">Все темы</option>{topics.map(t=><option key={t}>{t}</option>)}
      </select><select aria-label="Магазин решения" className="decision-tool max-w-full" value={filterStore} onChange={e=>{setOrigin(null);setStore(e.target.value)}}>
        {filterStore&&!stores.includes(filterStore)&&<option value={filterStore}>{filterStore}</option>}
        <option value="">Все магазины</option>{stores.map(t=><option key={t}>{t}</option>)}
      </select></>}
      {filtered&&<button className="decision-tool" onClick={()=>changeSection(active,true)}>Сбросить поиск</button>}
    </div>
    {filtered&&<p>{exact?'Открыто основание задачи. ':!visible.length?'Совпадений нет. ':'Поиск в разделе. '}CSV и PDF содержат все решения.</p>}
    {expanded&&last>0&&<nav data-pages410 className="flex flex-wrap items-center gap-2" aria-label="Страницы решений">
      <span aria-live="polite" className="tabular-nums">{offset+1}–{Math.min(offset+size,visible.length)} из {visible.length}</span>
      <button className="decision-tool" disabled={!current} onClick={()=>go(0)}>В начало</button>
      <button className="decision-tool" disabled={!current} onClick={()=>go(current-1)}>Назад</button>
      <button className="decision-tool" disabled={current===last} onClick={()=>go(current+1)}>Далее</button>
      <button className="decision-tool" disabled={current===last} onClick={()=>go(last)}>В конец</button>
    </nav>}
    {visible.slice(offset,offset+size).map((l,i)=><div key={offset+i} ref={exact?evidence:undefined} tabIndex={exact?-1:undefined} className="space-y-1 border-t pt-2" data-line250>
      <p>{[levels[l.status],l.store,l.sku].filter(Boolean).join(' · ')}</p>
      <b>{filterTopic?l.title.slice(filterTopic.length+3):l.title}{l.amount!==null?' · '+money(l.amount):''}</b>
      <p className="whitespace-pre-line">{l.detail}</p><p>{l.action}</p>
      {l.title.startsWith('Черновики · ')&&l.status==='check'&&<Draft470 key={l.detail} text={l.detail}/>}
    </div>)}
    {visible.length>6&&<button className="decision-tool" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Свернуть список':'Показать ещё '+Math.min(18,visible.length-6)+(visible.length>24?' · по 24 на странице':'')}</button>}
    {entries.length>0&&<div>
      <button className="decision-tool" onClick={save}>Сохранить периоды в историю</button>
      <p>Сохраняются все товары с расчётом во всех магазинах ({entries.length}), независимо от поиска и фильтров. Суммы и себестоимость останутся в этом браузере без шифрования. Не сохраняйте на общем устройстве.</p>
      <p role="status">{note}</p>
    </div>}
    <p>Варианты могут пересекаться. Не складывайте их. Совпадение с целью не доказывает эффект действия.</p>
    {printing&&createPortal(<div id="decision-print"><article>
      <header>ПУЛЬТ　 /　 РЕШЕНИЯ СОБСТВЕННИКА</header>
      <h1>Результаты и план действий</h1>
      {summary.reports.map(({shop})=><p key={shop.id}>{shop.label} · {marketName(shop.market)} · {shop.periods.join(' → ')}</p>)}
      <strong>{summary.result.title}: {summary.result.amount===null?'нет расчёта':money(BigInt(summary.result.amount))}</strong>
      <p>{summary.result.detail} {target!==null?'Цель: '+money(target):''}</p>
      <p>Сценарии не складываются. Изменение вклада не доказывает причинную связь.</p>
      {groups.map(g=><section key={g}><h2>{g}</h2>{lines.filter(l=>l.group===g).map((l,i)=><p key={i}>
        <b>{[levels[l.status],l.store,l.sku,l.title,l.amount===null?null:money(l.amount)].filter(Boolean).join(' · ')}</b><br/>{l.detail} {l.action}
      </p>)}</section>)}
    </article></div>,document.body)}
  </div>
}
