import {balance} from '@/lib/native-finance/balance235'
import {profit} from '@/lib/native-finance/profit235'
import {runway} from '@/lib/native-finance/runway235'
import {stress} from '@/lib/native-finance/stress235'
import {advice} from '@/lib/native-finance/advice235'
import type {finishCalendar} from '@/lib/native-finance/calendar234'
import {localDay} from '@/lib/native-finance/control229'
import {rubles} from '@/lib/native-finance/conditions228'
import {formatDriverMoney} from '@/lib/native-finance/money'

type Edit={edit:Record<string,string>;update:(patch:Record<string,string>)=>void}
type Props=Edit&{c:NonNullable<ReturnType<typeof finishCalendar>>;gain:number;period?:string;contribution:number|null}
type Repeat={id:string;label:string;first:string;months:string;sum:string}
const money=(n:number)=>formatDriverMoney(BigInt(n))
const style='border rounded px-2 py-1 w-32'
export function Regular235({edit,update}:Edit){
  const list:Repeat[]=JSON.parse(edit.repeats||'[]')
  function set(rows:Repeat[]){update({repeats:JSON.stringify(rows)})}
  return <div data-regular235 className="space-y-2">
    {list.map((r,i)=><div key={r.id} className="flex flex-wrap gap-2 items-end">
      {(['label','first','months','sum'] as const).map(k=><label key={k} className="grid">
        {{label:'Расход',first:'Первый платёж',months:'Всего месяцев',sum:'В месяц, ₽'}[k]}
        <input name={k} className={style} type={k==='first'?'date':'text'} value={r[k]}
          onChange={e=>set(list.map((v,j)=>i===j?{...v,[k]:e.target.value}:v))}/></label>)}
      <button className="decision-tool" onClick={()=>set(list.filter((_,j)=>i!==j))}>Убрать серию</button>
    </div>)}
    <button className="decision-tool" onClick={()=>set([...list,{id:crypto.randomUUID(),label:'',first:localDay(),months:'3',sum:''}])}>Добавить ежемесячный платёж</button>
    {list.length>0&&<p>В календарь попадут только даты ближайших 90 дней. Не повторяйте уже внесённые платежи.</p>}
  </div>
}
const names={sales:'Падение спроса · вклад под риском',logistics:'Логистика',returns:'Возвраты',purchase:'Закупочная стоимость проданного',ads:'Реклама'}
const keys=Object.keys(names) as (keyof typeof names)[]
function scenario(edit:Edit['edit'],net:number|null){
  if(!keys.every(k=>edit[k]&&edit[k+'Pct']))return null
  const driver=(suffix:string)=>Object.fromEntries(keys.map(k=>[k,rubles(edit[k+suffix])])) as Record<keyof typeof names,number>
  return stress(net??0,driver(''),driver('Pct'))
}
export function Director235({c,gain,contribution,period,edit,update,inventory}:Props&{inventory?:number|null}){
  function field(k:string,label:string){
    return <label className="grid gap-1">{label}<input name={k} className={style} inputMode="decimal"
      value={edit[k]??''} onChange={e=>update({[k]:e.target.value,...(['fixed235','tax235','taken235'].includes(k)?{verified235:''}:{})})}/></label>
  }
  const signature=JSON.stringify([period,contribution])
  const number=(key:string)=>edit[key]?rubles(edit[key]):null
  function result(){
    try{
      const b=balance(c.opening,inventory??number('inventory235'),c.events)
      const delay=Number(edit.delay235??'7')
      if(!Number.isInteger(delay)||delay<0||delay>90||edit.delay235==='')throw Error('Укажите задержку от 0 до 90 дней.')
      const runs=runway(c.today,c.opening,c.floor,c.events,delay)
      const p=profit(contribution,number('fixed235'),number('tax235'),edit.verified235===signature)
      const taken=number('taken235')
      const rec=advice(taken===null?null:p.net,taken??0,c.owner.safe,Math.max(...runs.map(r=>r.gap)),c.purchase,gain)
      return <>
        <p>В наличии {money(c.opening)} · ожидается {money(b.incoming)} · расходы и резервы плана {money(b.outgoing)} · через 90 дней {money(b.projected)}</p>
        <p>Остатки по себестоимости: {inventory!=null?money(inventory)+' из остатков и себестоимости':edit.inventory235?money(rubles(edit.inventory235))+' вручную':'нет оценки'}. Товар не считаем деньгами.</p>
        <p><b>{p.net===null?'Прибыль не подтверждена: '+p.missing.join('; '):'Прибыль периода: '+money(p.net)}</b></p>
        {taken===null?<p>Для расчёта вывода укажите уже выведенную сумму, включая 0.</p>:<p>{rec.action}</p>}
        {rec.take!==null&&rec.retain!==null&&<p>Лимит вывода: {money(rec.take)} · сохранить в бизнесе из прибыли: {money(rec.retain)}</p>}
        <p>В выбранном плане с хранением {money(c.purchase)} · ожидаемый результат {money(gain)}. В прибыль периода не включён.</p>
        {runs.map((r,i)=><p key={i}>{r.label} · {r.days} дн. без нарушения резерва{r.date?' · первый дефицит '+r.date+' · максимум '+money(r.gap):' в пределах календаря'}</p>)}
      </>
    }catch(e){return <p role="alert">{e instanceof Error?e.message:'Проверьте суммы'}</p>}
  }
  function simulate(){
    try{
      const p=profit(contribution,number('fixed235'),number('tax235'),edit.verified235===signature)
      const s=scenario(edit,p.net)
      if(!s)return <p>Укажите пять баз и процентов. Для отсутствующих факторов введите 0.</p>
      return <><p>{s.rows.map(r=>r.label+': '+money(r.loss)).join(' · ')}</p>
        <p><b>Снижение результата на {money(s.loss)}</b> · {p.net===null?'без подтверждённой прибыли показываем только изменение':'останется '+money(s.result)}</p>
        <p>Сначала проверьте: {[...s.rows].sort((a,b)=>b.loss-a.loss).find(r=>r.loss>0)?.label??'нет роста затрат'}.</p></>
    }catch(e){return <p>{e instanceof Error?e.message:'Проверьте сценарий'}</p>}
  }
  return <section data-director235 className="border-t pt-3 space-y-2">
    <h3 className="text-base font-semibold">Финансы собственника</h3>
    {result()}
    <details><summary className="cursor-pointer">Прибыль периода и условия расчёта</summary>
      <p>{contribution===null?'Нужны сверенные товары, себестоимость и общий период по всем магазинам.':'Вклад товаров за '+period+': '+money(contribution)}</p>
      <p>Вводите расходы за прошедший период, не плановые платежи. Данные относятся ко всем магазинам вместе.</p>
      <div className="flex flex-wrap gap-3">
        {inventory==null&&field('inventory235','Запасы сейчас, ₽')}{field('fixed235','Прочие расходы, ₽')}{field('tax235','Налоги, ₽')}{field('taken235','Уже выведено, ₽')}
        <label className="grid">Задержка, дней<input className={style} name="delay235" value={edit.delay235??'7'} onChange={e=>update({delay235:e.target.value})}/></label>
      </div>
      <label><input type="checkbox" checked={edit.verified235===signature} disabled={contribution===null}
        onChange={e=>update({verified235:e.target.checked?signature:''})}/> Учтены все расходы и налоги периода без повторов</label>
    </details>
    <details data-stress235><summary className="cursor-pointer">Стресс-тест прибыли</summary>
      <p>Независимые изменения. Не включайте одни и те же затраты в разные строки. Укажите вклад потерянных продаж и расходы на оставшийся объём.</p>
      {keys.map(k=><div key={k} className="flex gap-2 items-center flex-wrap py-1">
        <span className="w-72">{names[k]}</span>{field(k,'База, ₽')}{field(k+'Pct',k==='sales'?'Снижение, %':'Рост, %')}
      </div>)}
      {simulate()}
    </details>
  </section>
}
