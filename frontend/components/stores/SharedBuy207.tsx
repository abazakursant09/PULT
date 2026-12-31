import {useState} from 'react'
import {Journal215} from './Journal215'
import {Alerts211,offers212,type Risk} from './Alerts211'
import {Calendar210,type Timing} from './Calendar210'
import {joint} from '@/lib/native-finance/joint212'
import {alternative} from '@/lib/native-finance/alternative207'
import {formatDriverMoney,skuUnitPrice} from '@/lib/native-finance/money'
import type {StockItem} from './Clearance205'
import type {PulseShop} from '@/lib/native-finance/types'
import styles from '@/components/dashboard/cabinet.module.css'

const money=(n:number)=>formatDriverMoney(BigInt(n))
const field='w-full min-w-0 border rounded-md bg-transparent px-2 py-1 tabular-nums'
const names:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'ЯМ'}
type Snapshot={signals?:{portfolio?:{status:string;items:(StockItem&{timing210?:Timing;buy208?:{gain:number|null;limit:number|null;cover:number|null;reason:string}})[];start:string;end:string}};insightPeriods?:string[]}
function sources(shops:PulseShop[]){
  return shops.flatMap(shop=>{
    const report=(shop as Snapshot).signals?.portfolio
    if(report?.status!=='ok'||(shop as Snapshot).insightPeriods||!shop.revision)return []
    return (report.items??[]).flatMap(item=>{
      const a=item.auto207
      if(!a)return []
      const id=JSON.stringify([shop.market,shop.id,item.sku])
      const auto=item.buy208
      const limit=auto?.limit??null
      const gain=auto?.gain!=null&&Number.isSafeInteger(auto.gain)?(auto.gain/100).toFixed(2).replace('.',','):''
      const cost=a.cost&&Number.isSafeInteger(a.cost)?(a.cost/100).toFixed(2).replace('.',','):''
      return [{id,market:shop.market,sku:item.sku,name:names[shop.market]+' · '+shop.label+' · '+item.sku,
        scope:shop.costScope,risk:(shop as WithCalendar).calendar210?.risks?.[item.sku],
        timing:(shop as WithCalendar).calendar210?.timing?.[item.sku],revision:shop.revision,from:report.start,to:report.end,a,incoming:item.incoming,limit,cost,gain,auto}]
    })
  })
}
type WithCalendar={calendar210?:{risks?:Record<string,Risk>;timing:Record<string,Timing>;results:{sku:string;batch:string;status:string;forecast:number;net:number;variance:number}[]}}
type Review={sku:string;batch:string;decision:string;end:string;forecast:number;status:string;net:number;variance:number;reason?:string
  drivers:{margin:number;expense:number;donor:number};rating:{label:string;mae:number|null;count:number}}
function History({shop}:{shop:PulseShop}){
  const calendar=(shop as {calendar210?:{learning?:Array<Review&{arrival?:string}>
    totals214?:{count:number;pending:number;forecast:number;net:number;variance:number}
    checks214?:{sku:string;before:number;sold:number;next30:number;periods:number;season:number|null;model:string;context?:{trend:number;residual:number}}[]}}).calendar210
  const history=calendar?.learning??[]
  const total=calendar?.totals214
  const checks=calendar?.checks214??[]
  if(!history.length&&!checks.length)return null
  return <section data-learn213 className={styles.contour+' mb-3 text-sm space-y-2 tabular-nums'}>
    <b>Проверка по отчётам · {names[shop.market]} · {shop.label}</b>
    {!!total?.count&&<p data-total214>Эффект решений по подтверждённым партиям ({total.count}): {money(total.net)} при прогнозе {money(total.forecast)} · отклонение {money(total.variance)}</p>}
    {!!total?.pending&&<p>Без подтверждения: {total.pending}. В сумму не входят.</p>}
    {!!checks.length&&<details data-check214 open>
      <summary>Продажи при полном наличии · товаров: {checks.length}</summary>
      {checks.map(r=><div key={r.sku} className="border-t py-1">
        <p><b>{r.sku}</b> · по темпу прошлого периода {r.before} шт. → продано {r.sold} шт. · ориентир на 30 дней: {r.next30} шт.</p>
        <p>{r.periods<3?'Пока недостаточно периодов для выбора модели.':('По итогам проверок: '+r.periods+'. Выбран '+(r.model==='recent'?'темп последнего периода.':'средний темп за три периода.'))}
          {r.season!=null?' В этом месяце прошлых лет: '+r.season+' шт. (медиана).':''}</p>
        {r.context&&<p>По динамике других товаров магазина: {r.context.trend} шт. Остальная разница: {r.context.residual} шт. Причина не установлена.</p>}
      </div>)}
    </details>}
    {history.map((r,i)=><details key={JSON.stringify([r.sku,r.batch])} open={i===0} className="border-t pt-2">
      <summary>{r.sku} · {r.decision==='move'?'Перемещение':'Ускорение'} · партия {r.batch} · до {r.end} · прогноз {money(r.forecast)}
        {r.status==='ok'?' → факт '+money(r.net):r.status==='pending'?' · период не завершён':' · результат не подтверждён'}</summary>
      {r.arrival==='confirmed'&&<p>Поступление в срок подтверждено. Это не подтверждает прибыль.</p>}
      {r.arrival==='late'&&<p>Партия поступила позже плана.</p>}
      {r.arrival==='conflict'&&<p>Сверьте даты поступления партии.</p>}
      {r.status==='ok'?<>
        <p>Отклонение {money(r.variance)}: вклад продаж {money(r.drivers.margin)}, доплата {money(r.drivers.expense)}, потери исходного склада {money(r.drivers.donor)}.</p>
        <p>{r.rating.label} · {r.rating.mae===null?'Для корректировки нужны три завершённые партии.':'Средняя ошибка прогноза: '+money(r.rating.mae)+'.'}</p>
      </>:r.status==='hold'?<p>{r.reason==='conflict'?'Сверьте разные суммы одной версии отчёта.':'Проверьте дату действия, расходы и сопоставимую партию без вмешательства.'} В прогноз не включено.</p>:null}
    </details>)}
  </section>
}
export function SharedBuy207({shops}:{shops:PulseShop[]}){
  const rows=sources(shops)
  return <>{rows.length>0&&<Plan key={JSON.stringify(rows)} rows={rows}/>}
    {shops.map(shop=><Journal215 key={JSON.stringify([shop.costScope,shop.market,shop.id])} shop={shop}/>)}
    {shops.map(shop=><History key={shop.market+':'+shop.id} shop={shop}/>)}
    {shops.map(shop=>{
      const results=(shop as WithCalendar).calendar210?.results
      return results?.length?<details key={shop.id} className={styles.contour+' mb-3 text-sm'}>
        <summary>Итоги закупок · {names[shop.market]} · {shop.label}</summary>
        {results.map(r=><p key={JSON.stringify([r.sku,r.batch])}>{r.sku} · партия {r.batch} · {r.status==='ok'?
          'прогноз '+money(r.forecast)+' · факт '+money(r.net)+' · отклонение '+money(r.variance):'нет полного подтверждения результата'}</p>)}
      </details>:null
    })}
  </>
}
function Plan({rows}:{rows:ReturnType<typeof sources>}){
  const [amount,change]=useState('')
  const [entries,edit]=useState(()=>rows.map(r=>({cost:r.cost,gain:r.gain,qty:String(r.limit??''),yes:!!(r.limit&&r.cost&&r.gain)})))
  const budget=Number(skuUnitPrice(amount)??-1)
  const options=entries.flatMap((e,i)=>e.yes?[{id:rows[i].id,cost:Number(skuUnitPrice(e.cost)??0),
    gain:Number(skuUnitPrice(e.gain)??0),limit:/^\d{1,8}$/.test(e.qty)?Number(e.qty):0}]:[])
  const offers=offers212(rows)
  const valid=budget>=0&&(options.length>0||offers.length>0)&&options.every(o=>o.cost>0&&o.gain>0&&o.limit>0)
  const plan=valid?joint(budget,options,offers):null
  const best=plan?alternative(budget,options):null
  return <section data-shared-buy className={styles.contour+' space-y-3 mb-3 text-sm'}>
    <h2 className="font-semibold text-xl">Один бюджет на все магазины</h2>
    <label className="grid gap-1 max-w-xs">Свободно после резерва и платежей, ₽
      <input className={field} inputMode="decimal" value={amount} onChange={e=>change(e.target.value)}/>
    </label>
    <p>На 30 дней при прежнем темпе продаж и прибыли на единицу. Себестоимость из профиля используется как цена закупки. Проверьте актуальность периодов и сроки поступления товара в пути.</p>
    {rows.map((r,i)=>{
      const e=entries[i],update=(patch:Partial<typeof e>)=>edit(entries.map((x,j)=>i===j?{...x,...patch}:x))
      const n=plan?.orders[r.id]??0
      return <div key={r.id} data-buy-market={r.market} data-buy-sku={r.sku} className="border-t py-2 space-y-1">
        <b>{r.name}</b> · {r.from} — {r.to}
        <p>Продано: {r.a.sold??'нет данных'} · свободно: {r.a.stock??'неизвестно'} · в пути: {r.incoming??'неизвестно'}{r.auto?.cover!=null?' · запас на '+r.auto.cover+' дн.':''}</p>
        <p>{r.auto?.gain!=null?'Прибыль за период на штуку: '+money(r.auto.gain)+'. ':''}
          {r.limit===0?'Не закупать. ':r.limit!==null?'Лимит: '+r.limit+' шт. ':''}{r.auto?.reason}</p>
        {r.limit!==0&&<fieldset className="space-y-1">
        <legend>{r.limit===null?'Ручной сценарий · нет полного расчёта':'Расчёт по отчёту и профилю'}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(['cost','gain','qty'] as const).map((k,j)=><label className="grid gap-1" key={k}>
            {['Закупка, ₽/шт.','Прибыль, ₽/шт.','Лимит, шт.'][j]}
            <input className={field} inputMode="decimal" value={e[k]} onChange={ev=>update({[k]:ev.target.value,yes:false})}/>
          </label>)}
        </div>
        {r.limit!==null&&Number(e.qty)>r.limit&&<p>Выше расчётной потребности. Уменьшите лимит для включения в план.</p>}
        <label><input type="checkbox" disabled={r.limit!==null&&Number(e.qty)>r.limit} checked={e.yes} onChange={ev=>update({yes:ev.target.checked})}/> Учитывать в плане</label>
        </fieldset>}
        {plan&&e.yes&&<p className="font-semibold">{n?'Закупить '+n+' шт. на '+money(n*Number(skuUnitPrice(e.cost)))+' · прогноз +'+money(n*Number(skuUnitPrice(e.gain))):'Не закупать в этом плане'}</p>}
      </div>
    })}
    <Alerts211 rows={rows} plan={plan} budget={budget} buys={options}/>
    {plan&&<Calendar210 lines={rows.flatMap((r,i)=>{
      const qty=plan.orders[r.id]??0
      return qty?[{id:r.id,name:r.name,qty,spent:qty*Number(skuUnitPrice(entries[i].cost)),timing:r.timing}]:[]
    })}/>}
    <div data-buy-result aria-live="polite" className="border-t py-2 space-y-1">
      {plan?<><p className="font-semibold">{offers.length?'Всего по плану':'Закупка'} {money(plan.spent)} · остаток {money(budget-plan.spent)} · прогноз прибыли {money(plan.gain)}</p>
        {best&&!offers.length&&<p>Если выбрать только {rows.find(r=>r.id===best.id)?.name}: {money(best.gain)} прибыли. Разница: {money(plan.gain-best.gain)}.</p>}
        <p>Учтено позиций: {options.length} из {rows.length}. Заказы не отправляются.</p></>:
        <p>{valid?'Не удалось подобрать план. Проверьте повторы и сократите число вариантов.':'Введите бюджет и подтвердите позиции с положительными ценой, прибылью и лимитом.'}</p>}
    </div>
  </section>
}
