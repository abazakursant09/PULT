'use client'
import React,{useState} from 'react'
import {Portfolio,type BookPair} from './portfolio-484'
import {Owner508} from './owner-508'
import {inspect,catalog} from '@/lib/native-finance/reference388/report'
import {formatDriverMoney} from '@/lib/native-finance/money'
function cents(s:string){
 return /^\d{1,12}([,.]\d{1,2})?$/.test(s)?BigInt(s.split(/[,.]/)[0])*100n+BigInt((s.split(/[,.]/)[1]||'').padEnd(2,'0')):null
}
type Finding={sku:string;kind:string;before:string;after:string;effect:string;effectCents:string;diagnosis:string;nextStep:string;evidence:string;refs:number[][]}
type Analysis={title:string;lead:string;heads?:string[];rows:string[][];check:string;refs:number[][]}
type Slice={label:string;before:string;after:string;delta:string;amount:string;detail:string;refs:string[]}
export type Comparison={days:number;periods:string[];reports:string[];totals:string[][];costs:string[][];other:string[][]
 reference388?:unknown[]
 breakdown?:{weeks:Slice[];groups:Slice[]}
 dates:string[];basis:Record<string,[string,string]>;settlement:Analysis;performance:Analysis;largest:string[]|null
 concentration:Analysis;reverse:Analysis;unit:Analysis;portfolio:BookPair
 general:Analysis;ads:Analysis&{spend:string|null;before:string|null}
 leaders:Analysis&{leader:string;exposure:string|null};adjustment:string
 drivers:{headline:string;detail:string;bridge:string[][]}
 rank:{items:Finding[];mix:string;focus:string};economy:{metrics:string[][];notes:string[]}}
function Extended({docs}:{docs:unknown[]}){
 const [groups,apply]=useState<Record<string,string>>({})
 const [draft,edit]=useState<Record<string,string>>({})
 const [prices,setPrices]=useState<Record<string,string>>({})
 const [status,note]=useState('')
 const items=React.useMemo(()=>{
   try{return catalog(docs) as {id:string;qty:number;net:number;returned:boolean}[]}catch{return []}
 },[docs])
 const result=React.useMemo(()=>{
   try{return inspect(docs,groups) as {name:string;lines:string[]}[]}
   catch{return null}
 },[docs,groups])
 const [query,filter]=useState('')
 if(!result)return <p>Для расширенного разбора проверьте продажи, количества и отмены за сопоставимые дни.</p>
 return <details id="extended-analysis">
   <summary>Структура продаж, группы и восстановление начислений</summary>
   <p>Начисления за сопоставимые дни. Сценарии альтернативны, их эффекты не суммируются.</p>
   <label>Найти SKU или статью <input value={query} onChange={e=>filter(e.target.value)}/></label>
   <details><summary>Состав групп и закупочные цены</summary>
    <p>Одинаковые названия объединяют товары в одну группу. Пустая группа возвращает автоматический подбор. Цены для текущего расчёта не сохраняются.</p>
    {items.filter(t=>t.id.includes(query.trim())).slice(0,100).map(t=>{
      const cost=cents(prices[t.id]??'')
      return <div key={t.id} className="l-owner-tools"><b>{t.id}</b>
        <input aria-label={'Группа '+t.id} placeholder="Группа" maxLength={70} value={draft[t.id]??''} onChange={e=>{edit({...draft,[t.id]:e.target.value});note('Изменения не применены')}}/>
        <input aria-label={'Закупка '+t.id} placeholder="Цена, ₽" value={prices[t.id]??''} onChange={e=>setPrices({...prices,[t.id]:e.target.value})}/>
        {t.returned?'Сверить возвраты':cost===null?'Нужна цена':'После закупки: '+formatDriverMoney(BigInt(t.net)-cost*BigInt(t.qty))}
      </div>
    })}
    {items.length>100&&<p>Первые 100 совпадений. Для остальных укажите SKU в поиске.</p>}
    <button className="l-btn" onClick={()=>{apply(draft);note('Группы пересчитаны')}}>Применить группы</button> {status}
   </details>
   {result.map(({name,lines})=>{
     const visible=lines.filter(line=>line.toLowerCase().includes(query.trim().toLowerCase()))
     return visible.length?<details key={name}><summary>{name} · {visible.length}</summary>
       {visible.slice(0,100).map((text,i)=><p key={i}>{text}</p>)}
       {visible.length>100&&<p>Показаны первые 100 строк. Уточните поиск.</p>}
     </details>:null
   })}
 </details>
}
function CostScenario({c}:{c:Comparison}){
 const [sku,setSku]=useState(''),[value,setValue]=useState('')
 const price=cents(value),base=c.basis[sku]
 if(!Object.keys(c.basis).length)return null
 return <details className="no-print"><summary>Моя себестоимость · {c.dates[1]}</summary>
 <div className="fields"><label>SKU<select value={sku} onChange={e=>{setSku(e.target.value);setValue('')}}>
 <option value="">Выберите товар</option>{Object.keys(c.basis).map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Себестоимость единицы продажи, ₽<input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)}/></label></div>
 {base&&price!==null?<p>Реализация {formatDriverMoney(BigInt(base[0]))} − затраты на товар ({base[1]} ед.) {formatDriverMoney(price*BigInt(base[1]))} = {formatDriverMoney(BigInt(base[0])-price*BigInt(base[1]))}</p>:<p>Для расчёта укажите цену всего SKU, включая все части комплекта. Ввод добровольный, только в памяти.</p>}
 <p>Промежуточный расчёт по строкам реализации до возвратов, баллов, комиссий и других расходов. Для прибыли нужны связанные выкупы и расходы из позаказного отчёта.</p></details>
}
function Savings({c}:{c:Comparison}){
 const [choice,choose]=useState('top'),[percent,setPercent]=useState(''),[cost,setCost]=useState('')
 const list=c.rank.items
 if(!list.length)return null
 const selected=choice==='top'?list.slice(0,3):[list[Number(choice)]]
 const base=selected.reduce((sum,item)=>sum+BigInt(item.effectCents),0n)
 const rate=cents(percent),expense=cents(cost)
 const gross=rate!==null&&rate<=10000n?(base*rate+5000n)/10000n:null
 const hurdle=expense!==null&&base>0n?(expense*10000n+base-1n)/base:null
 const net=gross!==null&&expense!==null?gross-expense:null
 return <div id="savings" className="no-print" style={{paddingBlock:'24px'}}>
 <div className="l-caps">Сценарий　/　{c.days} дн. при том же числе начислений</div>
 <h3 className="l-serif">Стоит ли менять доставку?</h3>
 <p>Отклонение от прежней средней стоимости — <b>{formatDriverMoney(base)}</b>. Проверьте долю, которую реально устранить, например за счёт смены склада. Это сценарий, не прогноз.</p>
 <div className="fields">
 <label>Что проверяем<select value={choice} onChange={e=>{choose(e.target.value);setCost('');setPercent('')}}>
 <option value="top">Первые {Math.min(3,list.length)} позиции</option>
 {list.map((r,i)=><option key={i} value={i}>{r.sku} · {r.kind}</option>)}</select></label>
 <label>Устранимая доля, %<input inputMode="decimal" placeholder="0–100" value={percent} onChange={e=>setPercent(e.target.value)}/></label>
 <label>Затраты за период, ₽<input inputMode="decimal" placeholder="Введите 0, если нет" value={cost} onChange={e=>setCost(e.target.value)}/></label></div>
 <div aria-live="polite">
 {gross===null&&percent&&<p role="alert">Укажите от 0 до 100% с точностью до сотых.</p>}
 {cost&&expense===null&&<p role="alert">Укажите неотрицательные затраты в рублях и копейках.</p>}
 {gross!==null&&<p>До затрат: {formatDriverMoney(gross)}.</p>}
 {hurdle!==null&&<p>{hurdle>10000n?'Затраты не окупятся даже при устранении всей разницы.':'Порог окупаемости: '+(Number(hurdle)/100).toFixed(2).replace('.',',')+'% отклонения.'}</p>}
 {net!==null?<div className="l-owner-values"><div>После затрат<br/><b>{formatDriverMoney(net,true)}</b></div>
 <div>{net>0n?'Проверьте на малой партии до изменения всей поставки.':net===0n?'Только покрытие затрат.':'При этих условиях менять доставку невыгодно.'}</div></div>:<p>Введите оба значения. Учтите перевозку, приёмку и дополнительное хранение.</p>}
 </div>
 <p className="l-dim">После теста сравните тот же SKU за равный срок: среднее списание, число продаж и обратную доставку. Если изменились продажи или возвраты, одного расчёта логистики недостаточно.</p>
 </div>
}
export function Statement({c,local=false}:{c:Comparison;local?:boolean}){
 const table=(rows:string[][],heads=['Статья','С '+c.periods[0],'С '+c.periods[1],'Разница','Рост'])=><div style={{overflowX:'auto'}}><table style={{width:'100%',fontVariantNumeric:'tabular-nums'}}>
  <thead><tr>{heads.map((h,i)=><th key={h} style={{textAlign:i?'right':'left'}}>{h}</th>)}</tr></thead>
  <tbody>{rows.map(r=><tr key={r.join("|")}>{r.map((v,i)=><td key={i} style={{padding:'9px 4px',borderTop:'1px solid var(--line)',textAlign:i?'right':'left',whiteSpace:i?'nowrap':'normal'}}>{v}</td>)}</tr>)}</tbody>
 </table></div>
 const periods=<div className="l-caps">Ozon　/　{c.dates.join('　и　')}</div>
 const refs=(lines:number[][],title='Строки XLSX')=><details><summary>{title} · {lines.map(v=>v.length).join(' → ')}</summary>
 {lines.map((v,j)=><p key={j}>{c.dates[j]} · {v.join(', ')||'нет строк'}</p>)}</details>
 const analysis=(id:string,v:Analysis)=><div id={id} style={{paddingBlock:'24px'}}>
 {periods}<h3 className="l-serif">{v.title}</h3>
 <p>{v.lead}</p>{v.rows.length>0&&table(v.rows,v.heads||['Статья',...c.dates,'Изменение'])}
 <p><b>Что проверить. </b>{v.check}</p>
 {refs(v.refs,'Примеры строк XLSX')}</div>
 const position=(r:Finding)=><>
 <p>{r.diagnosis}</p><p><b>Проверка: </b>{r.nextStep}</p>
 <details><summary>Расчёт и строки XLSX · {r.refs.map(v=>v.length).join(' → ')}</summary>
 <p>{r.before} → {r.after}</p><p>{r.evidence}</p>
 {r.refs.map((v,j)=><p key={j}>{c.dates[j]} · {v.join(', ')}</p>)}</details></>
 const go=(id:string,label:string)=><button type="button" className="l-btn" onClick={()=>document.getElementById(id)?.scrollIntoView()}>{label}</button>
 return <section className="l-owner" id="statement">
 <div id="priorities" style={{paddingBlock:'20px'}}>
 {periods}
 <h3 className="l-serif">{c.drivers.headline}</h3>
 <div className="l-owner-values">
 {c.totals[0].slice(1,4).map((v,i)=><div key={i}>{[...c.dates,'Изменение'][i]}<br/><b>{v}</b></div>)}
 </div>
 <p>{c.drivers.detail}</p>
 {c.reference388&&<Extended docs={c.reference388}/>}
 <p className="l-dim">Учтены прямая и обратная логистика за вычетом отмен. Выдача отдельно.</p>
 {c.largest&&<p><b>Больше всего выросли списания: {c.largest[0]} · {c.largest[5]} ₽.</b> До встречных зачислений.</p>}
 <nav className="l-owner-tools">{go('owner508','Итог магазина')}{go('portfolio','Баланс по SKU')}{go('direct','Доставка')}{go('reverse','Возвраты')}{go('unit','После доставки')}{c.rank.items.length>0&&go('savings','Сценарий')}{go('drivers','Расходы')}{go('commission','Комиссия и баллы')}{go('performance','Реклама')}{go('economy','Продажи')}</nav>
 <h3 className="l-serif">Сегодня начни с этого</h3>
 {!!c.rank.items.length&&<p><b>{c.rank.focus} на проверку.</b> Сравниваем с прежней средней стоимостью при новом числе начислений. Это часть изменения, не доказанная переплата.</p>}
 {c.rank.items.slice(0,3).map((r,i)=><div key={i} className="l-owner-row">
 <div><strong>{i+1}. {r.kind} · SKU {r.sku}</strong></div><div><b>{r.effect}</b></div>
 <div style={{gridColumn:'1/-1'}}>{position(r)}</div></div>)}
 {!c.rank.items.length&&<p>Нет сопоставимых SKU с подтверждённым ростом средней стоимости.</p>}
 <details><summary>Все отклонения по SKU · {c.rank.items.length}</summary>
 {c.rank.items.map((r,i)=><details key={i}><summary>{r.sku} · {r.kind} · {r.effect}</summary>{position(r)}</details>)}</details>
 </div>
 <Owner508 book={c.portfolio} dates={c.dates} ads={c.ads} leaders={c.leaders} adjustment={c.adjustment}/>
 {analysis('general508',c.general)}
 {analysis('ads508',c.ads)}
 {analysis('leaders508',c.leaders)}
 <Portfolio book={c.portfolio} dates={c.dates}/>
 {analysis('direct',c.concentration)}
 {analysis('reverse',c.reverse)}
 {analysis('unit',c.unit)}
 <Savings c={c}/>
 <div id="drivers" style={{paddingBlock:'24px'}}>{periods}<h3 className="l-serif">Почему изменились расходы</h3>
 <p>Списания в рублях до зачислений и отмен. Строка отчёта не всегда соответствует одной услуге. Плюс — рост списаний.</p>
 {table(c.drivers.bridge.slice(0,8),['Статья','Число строк','Среднее','Из-за числа','Из-за среднего','Разница'])}
 <details><summary>Все статьи · {c.drivers.bridge.length}</summary>{table(c.drivers.bridge,['Статья','Строки','Среднее','Число','Среднее за строку','Разница'])}</details>
 <details><summary>Как повлияли объём, ассортимент и стоимость по SKU</summary>{c.rank.mix.split('\n').map(s=><p key={s}>{s}</p>)}</details>
 <p>После изменений сравните тот же SKU за равное число дней. Проверьте среднюю стоимость, обратные расходы и продажи.</p></div>
 {analysis('commission',c.settlement)}
 {analysis('performance',c.performance)}
 <div id="economy">{periods}<h3 className="l-serif">Что изменилось в продажах</h3>
 {table(c.economy.metrics,['Показатель',...c.dates,'Изменение'])}
 <p>Суммы со знаком отчёта. Н/д — нет строк или базы сравнения. Начисления не равны прибыли или выплате.</p>
 <CostScenario c={c}/>
 <details><summary>Как проверить показатели</summary>{c.economy.notes.map(s=><p key={s}>{s}</p>)}</details></div>
 <details><summary>Сверка с отчётами и все начисления</summary>
 {table(c.totals)}
 <h3 className="l-serif">Расходы по типу начисления</h3>
 {table(c.costs)}
 <h3 className="l-serif">Зачисления, отмены и смена знака</h3>{table(c.other)}
 <h3 className="l-serif">Сумма всех строк за полные периоды файлов</h3>
 {c.reports.map(r=><p key={r}>{r}</p>)}</details>
 {local&& <p className="l-dim">Один магазин по подтверждению продавца. Без привязки к ID и сохранения в историю.</p>}
 {go('priorities','К началу')}</section>
}
