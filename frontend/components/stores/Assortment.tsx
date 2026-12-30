import {useState} from 'react'
import {build} from '@/lib/native-finance/stock-calendar'
import {StockCalendar} from './StockCalendar'
import {CashPlan} from './CashPlan'
import type {PulseShop} from '@/lib/native-finance/types'
import type {compute} from './OwnerProfit'
import {classify,optimize,type Entry} from '@/lib/native-finance/assortment'
import {formatDriverMoney as rub,skuUnitPrice as read} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

const names:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'ЯМ'}
const b=BigInt
export function Assortment({shops,values}:{shops:PulseShop[];values:Record<string,ReturnType<typeof compute>[]>}){
  const [budget,setBudget]=useState('')
  const [reserve,setReserve]=useState('')
  if(!shops.some(s=>s.profitBasis?.some(i=>i.assortment)))return null
  const rows:ReturnType<typeof classify>=[]
  for(const s of shops){
    const group:Entry[]=[]
    for(const item of s.profitBasis??[]){
      const r=values[s.id]?.find(x=>x.item===item)
      if(!r?.ready||r.cost===null||!item.assortment||item.direct)continue
      group.push({id:JSON.stringify([s.id,item.sku]),market:names[s.market],shop:s.id,
        data:item.assortment,sku:item.sku,unit:item.unit,before:r.before,after:r.after,cost:r.cost})
    }
    if(!group.length||group.length!==s.profitBasis?.length)return <p className="mb-4">Ассортимент · {names[s.market]}: нужны сверенные продажи, себестоимость, остатки и история спроса всех SKU. Общая закупка не рассчитана.</p>
    rows.push(...classify(group))
  }
  if(new Set(rows.map(r=>r.data.asOf)).size!==1)return <p>Ассортимент: даты остатков не совпали. Обновите отчёты перед общей закупкой.</p>
  const cash=read(budget),safe=read(reserve)
  const plan=cash!==null&&safe!==null?optimize(rows,cash,safe):null
  const frozen=rows.reduce((n,r)=>n+r.frozen,b(0))
  const orders=rows.filter(r=>plan?.plan.has(r.id))
  const risks=rows.filter(r=>r.peer)
  const report=plan?build(rows,plan.plan,cash!,safe!):null
  return <><section aria-label="Управление ассортиментом" className={styles.contour+' mb-4 space-y-3 text-sm'}>
    <h2 className="text-xl font-semibold">Ассортимент · закупка на неделю</h2>
    <p>Остатки на {rows[0].data.asOf.split('-').reverse().join('.')} · сверх недельного спроса <b>{rub(frozen)}</b> по себестоимости. Это запас, а не убыток.</p>
    <div className="flex flex-wrap gap-4">
      <label>Общий бюджет, ₽ <input className="rounded border bg-transparent w-28 px-2 py-1" inputMode="decimal" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <label>Резерв денег, ₽ <input className="rounded border bg-transparent w-28 px-2 py-1" inputMode="decimal" value={reserve} onChange={e=>setReserve(e.target.value)}/></label>
    </div>
    {!plan?<p>{cash===null||safe===null?'Укажите бюджет и резерв, включая явный ноль.':safe>cash?'Резерв превышает бюджет.':'Проверьте лимиты поставщика, единицы товара и размер задачи. План остановлен.'}</p>:<>
      <p className="text-xl font-semibold">{report?.cash&&!report.cash.firstReserve?'Закупить':'Сценарий закупки'} на {rub(plan.spend)} · вклад {rub(plan.gain,true)}</p>
      {!!report?.cash?.firstReserve&&<p>Платежи затрагивают резерв. До заказа проверьте календарь ниже.</p>}
      <p>Резерв {rub(safe!)} · свободно сверх резерва {rub(plan.remaining)}. Сравнение с отсутствием закупки при продаже всей партии, после затрат на отправку, до налогов.</p>
      <div className="grid gap-3 sm:grid-cols-3">{orders.map(r=>{
        const q=plan.plan.get(r.id)!
        return <div key={r.id} className="rounded border p-3"><b>{r.market} · {r.sku}</b>
          <p>Купить {q} из {r.gap} недостающих</p>
          <p>{rub(r.cost*b(q)+b(r.data.fixed))} → вклад {rub(r.margin*b(q)-b(r.data.fixed),true)}</p></div>
      })}</div>
      {!orders.length&&<p>Выгодной партии в пределах бюджета и лимитов нет.</p>}
    </>}
    {risks.map(r=><p key={r.id}><b>{r.market} · возможное перетекание спроса.</b> {r.sku} и {r.peer?.sku}: до {r.data.overlap} выкупов в сопоставимых группах. Сверьте общий результат пары. Расширение приостановлено.</p>)}
    <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['Магазин · товар','ABC / XYZ','Спрос','Свободно + в пути','Излишек, ₽','Решение'].map(h=><th className="py-2 pr-3" key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id} className="border-t">
        <td className="py-1 pr-3">{r.market} · {r.sku}</td><td>{r.classes}</td><td>{r.data.demand}</td>
        <td>{r.data.stock-r.data.reserved} + {r.data.incoming}</td><td>{rub(r.frozen)}</td>
        <td>{r.exit?'Проверить вывод из продажи':r.hold?'Сначала сверка':!r.gap?'Не пополнять':!plan?'Нужен расчёт':plan.plan.has(r.id)?'Купить: '+plan.plan.get(r.id):'Отложить: лимиты или затраты'}</td>
      </tr>)}</tbody></table></div>
    <p>По каждому магазину: ABC выручки / ABC положительного вклада / XYZ спроса. Границы ABC: 80 и 95%, равные суммы вместе. X — разброс до 10%, Y — до 25%, Z — выше. Прочерк — нет положительной базы.</p>
    <p>Кандидаты на вывод: два периода в минусе и новая единица не окупается. Проверьте цену и условия закупки перед решением.</p>
  </section>
  {plan&&<CashPlan rows={rows} opening={cash!} reserve={safe!}/>}
  {plan&&<StockCalendar start={rows[0].data.asOf} reserve={safe!} report={report}/>}</>
}
