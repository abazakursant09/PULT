import {useEffect,useMemo,useState} from 'react'
import {empty586} from '@/lib/native-finance/empty586'
import {documents586} from '@/lib/native-finance/documents586'
import {Sync570} from './Sync570'
import {StoreMoney584} from './StoreMoney584'
import {levels,marketName,prepare250} from '@/lib/native-finance/board250'
import {decisions62} from '@/lib/native-finance/decisions62'
import {formatDriverMoney as rub,skuUnitPrice} from '@/lib/native-finance/money'
import {read66,write66} from '@/lib/native-finance/cost66'
import {Controls68,Save68} from './Capital68'
import {daily70} from '@/lib/native-finance/daily70'
import {Owner70} from './Owner70'
import {Input82} from './Input82'
import {Limit85} from './Limit85'
import {Timing86} from './Terms86'
import {Forecast87} from './Forecast87'
import {Action148} from './Action148'
import {Profit239} from './Profit239'
import {fingerprint469} from '@/lib/native-finance/expenses469'
import {owner159} from '@/lib/native-finance/owner159'
import {owner529} from '@/lib/native-finance/owner529'
import {needs519} from '@/lib/native-finance/needs519'
import {Value539} from './Value539'
import {Print268} from './Print268'
import {key85} from '@/lib/native-finance/plan85'
import type {PulseShop} from '@/lib/native-finance/types'

function UnitCost({shop,sku,revision}:{shop:PulseShop;sku:string;revision:number}){
  const [value,edit]=useState('')
  const [notice,tell]=useState('')
  useEffect(()=>{
    try{
      const saved=read66(window.localStorage,shop,sku)
      edit(saved==null?'':rub(saved).replace(/[^0-9,]/g,''))
    }catch{tell('Браузер не разрешает хранение цены.')}
  },[shop,sku,revision])
  function save(clear:boolean){
    const price=clear?null:skuUnitPrice(value)
    if(!clear&&!price){tell('Введите сумму больше нуля, например 85,50.');return}
    try{
      write66(window.localStorage,shop,sku,price)
      tell(clear?'Себестоимость удалена.':'Сохранено на этом устройстве. Расчёт обновлён.')
      window.dispatchEvent(new Event('history241'))
    }catch{tell('Цена не сохранена. Проверьте магазин и доступ к памяти браузера.')}
  }
  return <div className="space-y-2 mt-3">
    <h3>Себестоимость одной штуки, ₽</h3>
    <p className="s61hint">Необязательно. Цена хранится в этом браузере и применяется к новым отчётам этого товара. При смене закупочной цены обновите её.</p>
    <div className="flex flex-wrap gap-2">
      <input className="decision-tool w-32" aria-label="Себестоимость за штуку" placeholder="Например, 85" inputMode="decimal" value={value}
        onChange={e=>{edit(e.target.value);tell('Изменения ещё не применены.')}}/>
      <button type="button" className="decision-tool" onClick={()=>save(false)}>Пересчитать</button>
      <button type="button" className="underline" onClick={()=>save(true)}>Удалить цену</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
  </div>
}

import {priority359} from '../../lib/native-finance/priority359'
import {restore389,release509} from '../../lib/native-finance/history389'
type Args=Parameters<typeof prepare250>
const dates=(s:string)=>s.replace(/(\d{4})-(\d{2})-(\d{2})/g,'$3.$2.$1').replace(/(\.\d{4})\/(?=\d\d\.)/g,'$1–')
export function Seller62({summary,values,snapshot}:{summary:Args[0];values:Args[1];snapshot:Args[2]}){
  const [revision,bump]=useState(0)
  const [view,choose]=useState(0)
  const [filter,setFilter]=useState('')
  const [selected,pick]=useState(0)
  useEffect(()=>{
    const update=()=>bump(v=>v+1)
    window.addEventListener('history241',update)
    window.addEventListener('storage',update)
    update()
    return ()=>{window.removeEventListener('history241',update);window.removeEventListener('storage',update)}
  },[])
  const {shops,sections,hasGoods}=useMemo(()=>{
    let disk:Storage|undefined
    if(revision)try{disk=window.localStorage}catch{}
    const {ctx}=prepare250(summary,values,snapshot,null,disk)
    return {shops:ctx.shops,sections:decisions62(ctx,disk),hasGoods:!!ctx.entries.length}
  },[summary,values,snapshot,revision])
  const scopes369=shops.map(s=>s.costScope).sort().join(':')
  const [archiveError,setArchiveError]=useState(false)
  useEffect(()=>{
    if(!scopes369)return
    let alive=true
    const notice=(e:Event)=>setArchiveError((e as CustomEvent<boolean>).detail)
    window.addEventListener('archive389',notice)
    Promise.resolve().then(()=>alive&&restore389(scopes369.split(':'))||undefined)
      .then(()=>{if(alive)bump(v=>v+1)},()=>{if(alive)setArchiveError(true)})
    return ()=>{alive=false;release509();window.removeEventListener('archive389',notice)}
  },[scopes369])
  if(!sections.length)return null
  const store=shops.some(s=>s.id===filter)?filter:''
  const name=(id?:string)=>{
    const s=shops.find(s=>s.id===id)
    if(!s)return 'Все магазины'
    return marketName(s.market)+' · '+s.label+(shops.some(v=>v.id!==id&&v.label===s.label&&v.market===s.market)?' · '+id:'')
  }
  const global=[123,129].includes(view)||view===105||(view>=110&&view<115&&view!==112)||(view>=71&&view<83)||[9,12,14,26,28,31,36,37,44,45,46].includes(view)
  const focus=view===0?daily70(sections.map(section=>({...section,rows:section.rows.filter(r=>!store||!r.store||r.store===store)}))):[]
  const relevant=focus.filter(r=>!store||!r.store||r.store===store)
  const fallback=sections[view].rows.filter(r=>global||!store||r.store===store||!r.store)
  const rows=relevant.length?relevant:view===0?fallback.slice(0,3):fallback
  if(view===23&&!rows.length)rows.push({title:'Подтверждённых убытков не найдено',amount:null,status:'check',detail:'Товары без полного расчёта сюда не входят.',action:'Откройте рейтинг и проверьте товары вне рейтинга.'})
  const open=(i:number)=>{
    const item=rows[selected]
    const index=view>=89&&i>=89&&i!==130&&item?.sku
      ? related(i).findIndex(r=>r.store===item.store&&r.sku===item.sku) : -1
    choose(i)
    pick(Math.max(0,index))
  }
  const totals=shops.filter(s=>!store||s.id===store).map(s=>{
    const contribution=sections[6].rows.find(r=>r.store===s.id&&r.status==='fact')
    const delivery=sections[11].rows.find(r=>r.store===s.id&&r.title==='Доставка'&&r.status==='fact')
    return {id:s.id,row:contribution??delivery,section:contribution?6:11}
  })
  const primary=[0,21,26,33]
  const topics:[string,number[]][]=[
    ['Собственник',[149,143,147,142,146,144,148,145]],
    ['Обзор магазина',[136,131,137,135,134,132,138,133,139,140,141]],
    ['Стратегия и контроль',[130,125,126,127,128,129]],
    ['Решения по бизнесу',[119,120,121,122,123,124]],
    ['Проверка прогноза',[115,116,117,118]],
    ['Оборот капитала',[110,111,112,113,114]],
    ['Закупки в бюджете',[105,106,107,108,109]],
    ['Рост вклада по SKU',[100,101,102,103,104]],
    ['Качество товара',[53,54,55,56,57,58]],
    ['Поставщики',[59,60,61,62,63,64]],
    ['План закупок',[65,66,67,68,69,70]],
    ['Три площадки вместе',[71,72,73,74,75,76]],
    ['Управление бизнесом',[77,78,79,80,81,82]],
    ['Прямой разбор XLSX',[83,84,85,86,87,88]],
    ['Экономика товара',[94,89,90,91,92,93]],
    ['Как увеличить прибыль',[99,95,96,97,98]],
    ['Возвраты покупателей',[50,51,52]],
    ['От отчётов к решению',[42,47,48,...(sections[49].rows.length?[49]:[]),43,44,45,46]],
    ['Бизнес целиком',[37,38,39,40,41]],
    ['Результаты магазина',[6,12,1,11,13,14,19]],
    ['Товары и цены',[22,17,18,23,24,25,2,7,8]],
    ['Закупки и деньги',[30,28,29,31,35,36,16,9]],
    ['Решения и проверка',[27,32,34,5,10,15,20,3,4]]
  ]
  const related=(i:number)=>sections[i].rows.filter(r=>!store||r.store===store)
  const owner=sections[37].rows.at(-1)
  const net=hasGoods?sections[12].rows[0]:owner
  const n=selected<rows.length?selected:0
  const active=rows[n]
  const current=shops.find(s=>s.id===active?.store)
  const documents=documents586(view,shops,global?'':store,active)
  const expenseShop=view===143&&current?owner159(current):null
  const proof=view===5&&active?.status==='fact'?sections[7].rows.find(r=>r.store===active.store&&r.sku===active.sku&&r.status==='fact'):null
  const page=Math.floor(n/5)*5
  const overview=sections[131].rows
  const compact=view===0&&overview.length>0&&shops.every(s=>overview.some(r=>r.store===s.id))
  const combined=compact&&!store&&shops.length>1?owner529(shops,sections):null
  const go=(i:number,id:string,sku?:string)=>{
    const index=sku?sections[i].rows.filter(r=>!r.store||r.store===id).findIndex(r=>r.sku===sku):0
    if(index<0)return
    setFilter(id)
    choose(i)
    pick(index)
  }
  return <section data-money62 className="seller61 space-y-3">
    <Sync570 scopes={scopes369} blocked={archiveError}/>
    {archiveError&&<p role="alert">История не синхронизирована. Обновите страницу и сверьте последние сохранённые суммы перед повторной правкой.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-semibold">{view===0?'Сегодня начните с этого':sections[view].name}</h2>
      {view===0&&!compact&&related(100).length>0&&<button type="button" className="decision-tool" onClick={()=>open(100)}>{sections[100].name}</button>}
      {!compact&&view<105&&sections[105].rows.length>0&&<button type="button" className="decision-tool" onClick={()=>{setFilter('');open(105)}}>{sections[105].name}</button>}
      <select className="decision-tool max-w-full" aria-label="Магазин для сравнения" value={store} onChange={e=>{setFilter(e.target.value);pick(0)}}>
        <option value="">Все магазины</option>
        {shops.map(s=><option key={s.id} value={s.id}>{name(s.id)}</option>)}
      </select>
    </div>
    {compact&&<div data-owner208 className="space-y-3">
      <p className="s61hint">Вклад товаров — после переменных затрат, до налогов и постоянных расходов.</p>
      {combined&&<div data-owner529>
        <strong>{combined.amount===null?'Общий итог пока не рассчитан':combined.title+' · '+rub(combined.amount)}</strong>
        <p className="s61hint">{combined.amount===null&&new Set(shops.map(s=>s.periods[1])).size>1?
          'У магазинов разные периоды. Для сравнения загрузите отчёты за одни и те же даты.':dates(combined.action)}</p>
      </div>}
      {related(131).map(r=>{
        const id=r.store!
        const ready=r.status==='fact'&&r.amount!=null
        const {row:step,index}=priority359(sections,id)??{row:r,index:131}
        const shop=shops.find(s=>s.id===id)
        // A workbook cannot supply the seller's own unit cost.
        const costEntry=/Заполните «Себестоимость SKU»/i.test(step.title)
        const missing=!ready&&shop&&!costEntry&&!step.action.includes('сторно')?needs519(shop):null
        return <div className="s61grid" key={id}>
          <button type="button" className="s61item" style={{display:'block',width:'100%',textAlign:'left'}} aria-pressed={ready} onClick={()=>go(131,id)}>
            <span style={{display:'block'}}>{name(id)}</span>
            <StoreMoney584 store={id} period={shop?.periods[1]??''} summary={r}
              profits={sections[143].rows} expenses={sections[11].rows} charges={sections[84].rows}/>
            <small style={{display:'block'}}>{dates(shop?.periods[1]??r.detail.split(' · ')[0])}</small>
          </button>
          <div className="space-y-2">
            <strong>{step.sku&&!step.title.includes(step.sku)?'SKU '+step.sku+' · ':''}{step.title}</strong>
            {step.status==='model'&&step.amount!=null&&<p className="s61hint">Сценарий: {rub(step.amount,true)}. Не гарантия роста.</p>}
            <p>Следующий шаг: {dates(missing?.action??step.action)}</p>
            {missing&&<details data-missing519><summary>Какой XLSX нужен?</summary>
              <p>{missing.title}. {dates(step.action)}</p>
            </details>}
            <button className="underline" type="button" onClick={()=>go(index,id,step.sku)}>Разобрать →</button>
          </div>
        </div>
      })}
      <div className="flex flex-wrap gap-2"><Print268 sections={sections} store={store} name={name}/>{[143,89,137].map(i=>
        <button key={i} className="decision-tool" type="button" onClick={()=>open(i)}>{sections[i].name}</button>)}</div>
    </div>}
    {view<49&&!compact&&<>
    <div className="s63totals">{(view===0||view===37)&&owner?.status==='fact'&&owner.amount!==null?
      <>
        <button type="button" onClick={()=>{open(37);pick(1)}}><span>Прибыль собственника · все магазины</span>
          <strong>{rub(owner.amount,true)}</strong><small>После общих расходов →</small></button>
        <button type="button" onClick={()=>open(37)}><span>Вклад товаров</span>
          <strong>{rub(sections[37].rows[0].amount!)}</strong><small>До общих расходов →</small></button>
        <button type="button" onClick={()=>{open(37);pick(1)}}><span>Общие расходы</span>
          <strong>{rub(sections[37].rows[0].amount!-owner.amount)}</strong><small>Налоги, постоянные и прочие →</small></button>
      </>:totals.map(({id,row,section})=>
      <button type="button" key={id} onClick={()=>{setFilter(id);open(section)}}>
        <span>{name(id)}</span>
        <strong>{row?.amount==null?'Нужны данные':rub(row.amount,section===6)}</strong>
        <small>{!row?'Проверить исходные суммы →':section===6?'Изменение вклада →':'Доставка за последний период →'}</small>
      </button>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="s61hint">{(view===0||view===37)&&owner?.status==='fact'?'По XLSX и введённым расходам за '+dates(shops[0].periods[1]):hasGoods?'Вклад указан до налогов и постоянных расходов.':'Расходы по отчётам не равны убыткам. Периоды магазинов могут различаться.'}</span>
      {net&&<button className="underline" data-net64 onClick={()=>open(hasGoods?12:37)}>Прибыль собственника: {net.status==='fact'&&net.amount!=null?rub(net.amount):'чего не хватает'} →</button>}
    </div>
    </>}
    <div className="flex flex-wrap gap-1">{!compact&&primary.map(i=>
      <button type="button" data-view62={i} key={i} className="decision-tool" aria-pressed={i===view}
        onClick={()=>open(i)}>{sections[i].name}</button>)}
      <select className="decision-tool max-w-full" aria-label="Подробный разбор" value={primary.includes(view)?'':view}
        onChange={e=>open(Number(e.target.value))}>
        <option disabled value="">Все расчёты</option>
        {compact&&<optgroup label="Быстрый переход">{primary.slice(1).map(i=><option key={i} value={i}>{sections[i].name}</option>)}</optgroup>}
        {topics.map(([title,ids])=><optgroup key={title} label={title}>{ids.map(i=>
          <option value={i} key={i}>{sections[i].name}</option>)}</optgroup>)}
      </select>
    </div>
      {!compact&&<>
      {(view===0||view===37||view===26||(view>=42&&view<105))&&<div className="flex flex-wrap gap-3">
        {(view===0?[...(related(89).length?[89]:[]),...(related(86).length?[86]:[]),...(sections[81].rows.length?[81]:[]),...(sections[73].rows.length?[73]:[]),42,47,50,53,59,...(related(70).length?[70]:[]),48,...(sections[49].rows.length?[49]:[]),45]:view>=89?[89,92,90,91,93]:view>=83?[86,83,84,85,87,88]:view>=77?[81,77,78,79,80,82]:view>=71?[73,72,74,71,75,76]:view>=65?[70,65,66,67,68,69]:view>=59?[59,60,61,62,63,64,70]:view>=53?[53,54,55,56,57,58,59]:view>=50?[50,51,52,53]:view===26?[46,44]:view===37?[45,42]:view>=47?[42,47,48]:[42,43,44,45,46]).filter(i=>i!==view).map(i=>
          <button type="button" className="decision-tool" key={i} onClick={()=>open(i)}>{sections[i].name}</button>)}
      </div>}
    {view>=22&&<>
      {view===37&&<Owner70 shops={shops}/>}
      {view>=37&&view<=41&&<div className="flex flex-wrap gap-3">{[37,38,39,40,41].filter(i=>i!==view).map(i=>
        <button type="button" key={i} className="underline" onClick={()=>open(i)}>{sections[i].name}</button>)}</div>}
      {view>=38&&view<=41&&<p className="s61hint">История рассчитана по текущей себестоимости за штуку. Сравнение периодов не доказывает причину изменения.</p>}
      {[26,28,29,30,31,35,36].includes(view)&&<div className="flex flex-wrap gap-3">
        {[30,28,35,36].filter(i=>i!==view).map(i=><button type="button" className="underline" key={i} onClick={()=>open(i)}>{sections[i].name}</button>)}
      </div>}
      {[32,33,34].includes(view)&&<div className="flex flex-wrap gap-3">{[32,33,34].filter(i=>i!==view).map(i=>
        <button key={i} className="underline" type="button" onClick={()=>open(i)}>{sections[i].name}</button>)}</div>}
      {(view===26||view===28)&&<Controls68 shops={shops}/>}
      {view===26&&<Save68 shops={shops} rows={rows}/>}
      {view===30&&current&&active?.sku&&<Controls68 key={current.id+':'+active.sku} shops={[current]} sku={active.sku}/>}
      {view===26&&<p className="s61hint">В разделе «Запасы» укажите остатки, товар в пути и сроки. Если платежей нет, введите 0.</p>}
      <p className="s61hint">{[
        'Рейтинг внутри магазина. Вклад после себестоимости, до налогов и постоянных расходов.',
        'Один период в минусе — повод для проверки, а не для снятия товара.',
        'Сценарий, не прогноз спроса. Перед тестом пересчитайте комиссии.',
        'Расходы по товару не доказывают окупаемость конкретной кампании.',
        'Суммы в списке — стоимость закупки. Перед заказом проверьте остатки и спрос.',
        'Разница между соседними периодами при одной закупочной цене. Это не доказанный эффект действия.'
      ][view-22]}</p>
    </>}
    {view===20&&<p className="s61hint">Сроки — ориентиры для вашей работы. Суммы из плана не прибавляйте к прибыли.</p>}
    {view===47&&<p className="s61hint">Сначала защитите деньги, затем проверьте возможности роста. Суммы не складываются.</p>}
    {view>=142&&<div className="flex flex-wrap gap-2"><Print268 sections={sections} store={store} name={name}/>
      {[149,143,147,142,146,144,148,145,89].filter(i=>i!==view).map(i=><button key={i} className="decision-tool" type="button" onClick={()=>open(i)}>{sections[i].name}</button>)}
    </div>}
    {view>=131&&view<142&&<div className="flex flex-wrap gap-2">
      {(view===133||view>=139?[136,133,139,140,141]:view===132||view===138?[136,132,138,122,89]:[136,131,137,134,135,89]).filter(i=>i!==view).map(i=><button key={i} className="decision-tool" type="button" onClick={()=>open(i)}>{sections[i].name}</button>)}
    </div>}
    {view>=119&&view<131&&<div className="flex flex-wrap gap-2 items-center">
      {(view>=125?[130,125,126,127,128,129,view===130?119:view-6]:[119,120,121,122,123,124,view+6]).filter(i=>i!==view).map(i=>
        <button type="button" className="decision-tool" key={i} onClick={()=>open(i)}>{sections[i].name}</button>)}
      {global&&<span className="s61hint">Общий расчёт по всем магазинам</span>}
    </div>}
    {view===0&&sections[130].rows.length>0&&<button type="button" className="decision-tool" onClick={()=>open(130)}>Решения собственника</button>}
    {(view===0||view>=105&&view<119)&&sections[115].rows.length>0&&<div className="flex flex-wrap gap-2 items-center">
      {(view>=115?[115,116,117,118,105]:[115]).filter(i=>i!==view).map(i=>
        <button key={i} className="decision-tool" type="button" onClick={()=>open(i)}>{sections[i].name}</button>)}
      {view>=115&&<span className="s61hint">Прогноз при наличии товара. Диапазон сценариев не гарантирует результат.</span>}
    </div>}
    {view>=110&&view<115&&<div className="space-y-2">
      <div className="flex flex-wrap gap-2">{[105,110,111,112,113,114].filter(i=>i!==view).map(i=>
        <button type="button" key={i} className="decision-tool" onClick={()=>open(i)}>{sections[i].name}</button>)}</div>
      <p className="s61hint">{view===110?'В списке — разница с одной волной закупок. Сроки не складываются. ':''}Сценарий, не факт выплат. День 0 — первый заказ. Базовый спрос снижен на 10%.</p>
      {view===110&&<Timing86 shops={shops} name={name}/>}
    </div>}
    {view>=105&&view<110&&<div className="flex flex-wrap gap-2 items-center">
      {[105,110,106,107,108,109,100].filter(i=>i!==view).map(i=>
        <button type="button" key={i} className="decision-tool" onClick={()=>open(i)}>{sections[i].name}</button>)}
      <span className="s61hint">{view>=108?'Расчёт для максимальной партии по спросу. Фактический лимит смотрите в разделе «Состав закупки».':'Один бюджет на все магазины. Объём ограничен меньшими продажами за два периода со снижением на 10%. Заказ не отправляется.'}</span>
    </div>}
    {view===105&&<Limit85 key={key85(shops)} scope={key85(shops)} reset={()=>pick(0)}/>}
    {view>=89&&view<105&&<div className="flex flex-wrap gap-2 items-center">
      {(view>=100?[100,101,102,103,104]:[100,94,99,95,96,97,98]).filter(i=>i!==view&&related(i).length).map(i=>
        <button type="button" key={i} className="decision-tool" onClick={()=>open(i)}>{sections[i].name}</button>)}
      <span className="s61hint">{view===100?'В списке — прирост при неблагоприятном сценарии. Сначала более свежий период, затем больший прирост и меньшие вложения. Это не гарантированный доход.':view>=95?'Варианты рассчитаны отдельно. Не складывайте эффект и не принимайте его за прогноз спроса.':'Вклад до налогов и постоянных расходов. Расходы из отчёта учтены один раз.'}</span>
    </div>}
    {view>=83&&view<89&&<p className="s61hint">По строкам XLSX · Начисления не равны прибыли. Разница между периодами не доказывает эффект действия.</p>}
    {view>=77&&view<83&&<p className="s61hint">WB, Ozon и Яндекс Маркет · {view===82?'Только операции с подтверждённой связью.':'Один план на три площадки. Не складывайте прогноз с фактом.'}</p>}
    {view>=71&&view<77&&<p className="s61hint">WB, Ozon и Яндекс Маркет вместе · Один бюджет на 30 дней. Не складывайте с отдельными планами магазинов.</p>}
    {view>=65&&view<71&&<p className="s61hint">{rows.length?'План на 30 дней по бюджету магазина. Расчёт при сохранении спроса, без отправки заказов.':'Для плана нужны данные о продажах, запасах, бюджете и сроках поставщиков.'}</p>}
    {view>=59&&view<65&&<p className="s61hint">{view>=62?'Сценарий при повторении условий поставки. Заказ не отправляется.':'Учитываем недостачу и брак при приёмке отдельно от возвратов покупателей.'}</p>}
    {view>=53&&view<59&&<p className="s61hint">{view===57?'Оценка по сценарию, не обещание экономии. Никакие изменения не применяются.':'Один и тот же возврат виден в нескольких разборах. Суммы между разделами не складываются.'}</p>}
    {view>=50&&view<53&&<p className="s61hint">{view===50?'Сумма в списке — расходы на обратную доставку по связанным возвратам. Возврат выручки и компенсации показаны отдельно.':view===51?'Это сценарий для проверки. Пульт не меняет цены и закупки.':'Сравниваем расходы, а не доказанный эффект действий продавца.'}</p>}
    {view===49&&<p className="s61hint">Учебная сверка партии по исходным продажам. Не прибавляйте этот результат к прибыли магазина: часть операций может уже входить в начисления.</p>}
    {view===48&&<p className="s61hint">Сравнение в этом браузере. Изменение вклада само по себе не доказывает, что сработало ваше действие.</p>}
    {global&&<p>Расчёт по всем магазинам. Фильтр магазина на него не влияет.</p>}
    {view===0&&<p className="s61hint">До трёх приоритетов на сегодня. Суммы показывают масштаб проблемы, а не обещанную экономию.</p>}
    {view===36&&<p className="s61hint">Осторожный сценарий с поправкой по последней сверке. Не прибавляйте к основному плану.</p>}
    {active?<div className="s61grid">
      <div>
        {rows.slice(page,page+5).map((r,i)=>
          <button key={page+i} type="button" className="s61item" data-option62 aria-pressed={page+i===n} onClick={()=>pick(page+i)}>
            <span><b>{view===0&&r.sku?'SKU ':''}{r.sku||r.title}</b><small>{name(r.store)}</small>
              {r.sku&&<small>{r.title}</small>}</span>
            <span className="text-right">{r.amount!=null&&<b>{rub(r.amount,![24,25,26,50,51].includes(view))}</b>}<small>{levels[r.status]}</small></span>
          </button>)}
        {rows.length>5&&<div className="flex items-center justify-between mt-2">
          <button className="decision-tool" disabled={!page} onClick={()=>pick(page-5)}>Назад</button>
          <span>{page+1}–{Math.min(page+5,rows.length)} из {rows.length}</span>
          <button className="decision-tool" disabled={page+5>=rows.length} onClick={()=>pick(page+5)}>Далее</button>
        </div>}
      </div>
      <article aria-live="polite" data-detail62>
        <div className="s61hint">{[name(active.store),active.sku,levels[active.status]].filter(Boolean).join(' · ')}</div>
        <div className="text-xl font-semibold">{active.title}</div>
        {dates(active.detail.split(' Источник: ')[0]).split('\n').map((part,i)=><p key={i}>{part}</p>)}
        {active.detail.includes(' Источник: ')&&<details open={view===11} key={view}>
          <summary>Строки XLSX</summary><p>{active.detail.split(' Источник: ').slice(1).join(' Источник: ')}</p>
        </details>}
        {view===21&&current&&active.sku&&<UnitCost key={JSON.stringify([current.costScope,current.id,active.sku])} shop={current} sku={active.sku} revision={revision}/>}
        {view===115&&current&&<Forecast87 key={JSON.stringify([current.id,active.sku,current.periods,revision])} shop={current} shops={shops} cards={sections[115].rows} card={active}/>}
        {expenseShop&&<Profit239 key={fingerprint469(expenseShop)} shop={expenseShop}/>}
        {(view===142||view===103)&&<Value539 key={JSON.stringify([current?.costScope,active.sku,active.title,active.detail,view])} row={active}/>}
        {view>=119&&view<131&&<Action148 key={JSON.stringify([view,current?.id,active.sku,current?.periods,n])} shop={current} shops={shops} card={active} target={view===129}/>}
        {view>=89&&current&&active.sku&&<Input82 key={JSON.stringify([current.costScope,current.id,active.sku,current.periods])} shop={current} sku={active.sku}/>} 
        {proof&&<><h3>Что изменило вклад</h3><p>{proof.detail}</p></>}
        {view===20?active.action.split(/ (?=Дни \d+–\d+:)/).map((phase,i)=>{
          const [when,...text]=phase.split(': ')
          return <div key={i}><h3>{when}</h3><p>{text.join(': ')}</p></div>
        }):<>
          <h3>Следующий шаг</h3><p>{active.action.split(' Критерий: ')[0]}</p>
          {active.action.includes(' Критерий: ')&&<><h3>Как проверить</h3><p>{active.action.split(' Критерий: ')[1]}</p></>}
        </>}
        {view===0&&active.status==='fact'&&active.sku&&sections[8].rows.some(r=>r.store===active.store&&r.sku===active.sku)&&<button className="decision-tool mt-3" onClick={()=>{
          setFilter(active.store??'')
          choose(8)
          pick(Math.max(0,sections[8].rows.filter(r=>r.store===active.store).findIndex(r=>r.sku===active.sku)))
        }}>План восстановления →</button>}
        {(view===42||view===48)&&current&&<a className="decision-tool inline-block mt-3" href={'/dashboard/stores/'+encodeURIComponent(current.id)+'/import'}>Загрузить отчёты магазина →</a>}
        {view===47&&current&&active.sku&&sections[48].rows.some(r=>r.store===current.id&&r.sku===active.sku)&&<button className="decision-tool mt-3" type="button" onClick={()=>{
          setFilter(current.id);choose(48);pick(Math.max(0,sections[48].rows.filter(r=>r.store===current.id||!r.store).findIndex(r=>r.sku===active.sku)))
        }}>Проверить результат →</button>}
        {view>=50&&current&&<a className="decision-tool inline-block mt-3" href={'/dashboard/stores/'+encodeURIComponent(current.id)+'/import'}>Загрузить следующую выгрузку →</a>}
        {view>=22&&view<49&&current&&active.sku&&<button className="decision-tool mt-3" type="button" onClick={()=>{
          setFilter(current.id);choose(21);pick(Math.max(0,sections[21].rows.filter(r=>r.store===current.id).findIndex(r=>r.sku===active.sku)))
        }}>Расчёт и себестоимость →</button>}
        {view===0&&active.sku&&sections[33].rows.some(r=>r.store===active.store&&r.sku===active.sku)?
          <button type="button" className="decision-tool mt-3" onClick={()=>{setFilter(active.store??'');choose(33);pick(related(33).filter(r=>r.store===active.store).findIndex(r=>r.sku===active.sku))}}>Разобрать недобор →</button>:
        view<20&&related(20).some(r=>r.store===active.store)&&<button type="button" data-plan65 className="decision-tool mt-3" onClick={()=>{
          setFilter(active.store??'')
          choose(20)
          pick(Math.max(0,sections[20].rows.filter(r=>r.store===active.store).findIndex(r=>r.sku===active.sku)))
        }}>Открыть план магазина →</button>}
        {active.status==='model'&&view!==8&&view<22&&<p className="s61hint">Это прогноз. Не складывайте варианты одного товара. Сравните результат после следующей загрузки.</p>}
      </article>
    </div>:<p data-empty586={view}>{empty586(view) || (view===13?'В доступных строках нет сигналов для проверки. Это не подтверждает полноту начислений. Сверьте комплект XLSX и детализацию по операциям.':'Нет подтверждённых позиций для этого раздела. Проверьте комплект отчётов и себестоимость.')}</p>}
    {documents&&<aside data-documents586={view} className="space-y-2" aria-label="Проверка комплекта документов">
      <h3 className="font-semibold">{documents.title}</h3>
      {documents.items.map(({shop,lines})=><div key={shop.id}>
        <b>{name(shop.id)}</b>
        <ul className="s61hint">{lines.map(line=><li key={line}>{dates(line)}</li>)}</ul>
        {!(current===shop&&(view===42||view>=50))&&
          <a className="decision-tool inline-block mt-2" href={'/dashboard/stores/'+encodeURIComponent(shop.id)+'/import'}>
            Проверить отчёты магазина →
          </a>}
      </div>)}
    </aside>}
    </>}
  </section>
}
