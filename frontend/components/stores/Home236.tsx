import {digest,type Snapshot} from '@/lib/native-finance/home236'
import {restore} from '@/lib/native-finance/restore239'
import {Restore239} from './Restore239'
import {Board250} from './Board250'
import {Seller61} from './Seller61'
import {Seller62} from './Seller62'
import type {stock} from '@/lib/native-finance/stock236'
import type {PulseShop} from '@/lib/native-finance/types'
import type {Row236} from '@/lib/native-finance/types236'
import {formatDriverMoney} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

const money=(n?:number|null)=>n==null?'Нет расчёта':formatDriverMoney(BigInt(n))
type Props={shops:PulseShop[];values:Record<string,Row236[]>;snapshot:Snapshot|null;inventory:ReturnType<typeof stock>;go:(tab:number)=>void}
export function Home236({shops,values,snapshot:s,inventory,go}:Props){
  const summary=digest(shops,values,s)
  const {reports,actions,result,investigations}=summary
  return <section data-home236 className={styles.contour+' mb-3 text-sm space-y-3 tabular-nums'}>
    <Seller62 summary={summary} values={values} snapshot={s}/>
    <details data-expenses64><summary className="cursor-pointer font-medium">Комплект XLSX и подробная динамика расходов</summary>
      <Seller61 shops={shops}/>
    </details>
    <details open={result.amount!=null}><summary className="cursor-pointer font-medium">Финансы собственника</summary>
    <div className="grid gap-3 sm:grid-cols-3">
      <div data-diagnosis237>{result.title}<strong className="block text-lg">{money(result.amount)}</strong>{result.detail}</div>
      <div>Свободно по календарю<strong className="block text-lg">{money(s?.safe)}</strong>С учётом резерва, не сумма к выводу</div>
      <div>Товар по себестоимости<strong className="block text-lg">{money(inventory.amount)}</strong>{inventory.date}</div>
    </div>
    {actions.length>0&&<b>Что проверить первым</b>}
    {actions.map((a,i)=><div key={a.id}>
      <button className="text-left underline font-medium" onClick={()=>go(a.tab)}>{i+1}. {a.title}{a.amount!=null?' · '+money(a.amount):''} →</button>
      <p>{a.detail}</p></div>)}
    </details>
    <details><summary className="cursor-pointer">Изменения по магазинам и риски</summary>
      {reports.map(({shop,metrics,adverse,stress,reason,needs,scaled})=><div className="my-3" key={shop.id}>
        <b>{({wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'} as Record<string,string>)[shop.market]??shop.market} · {shop.label} · {shop.periods.join(' → ')}</b>
        <p>{reason}</p>
        {scaled&&scaled.beforeDays!==scaled.afterDays&&<p>Сравниваем {scaled.beforeDays} и {scaled.afterDays} дн. Для оценки риска пересчитали прошлый месяц на {scaled.afterDays} дн. по среднему за день.</p>}
        {metrics.map(m=><details key={m.key}><summary className="cursor-pointer">{m.label}: {money(m.before)} → {money(m.after)}{scaled&&scaled.beforeDays!==scaled.afterDays&&' · за одинаковое число дней: '+money(scaled.metrics.find(x=>x.key===m.key)?.before)+' → '+money(m.after)}</summary>{m.ref}</details>)}
        {!!needs.length&&<p>{needs[0]}</p>}
        {adverse.map(r=><p key={r.key}>{r.label}: {r.direction==='down'?'снижение':'рост'} на {money(r.loss)}</p>)}
        {stress.map((v,i)=><p key={i}>{v.label}: если повторится {v.rate===null?'изменение в рублях':'изменение на '+v.rate.toLocaleString('ru-RU')+'%'}, отклонение составит ещё {money(v.impact)}.</p>)}
      </div>)}
      <p>Это отдельные сценарии, не прогноз прибыли. Не складывайте их между собой.</p>
      {inventory.missing.slice(0,5).map((v,i)=><p key={i}>{v}</p>)}
      {s?.missing.map(v=><p key={v}>{v}</p>)}
    </details>
    {investigations.length>0&&<details data-investigation238>
      <summary className="cursor-pointer font-medium">Разбор расходов и потерь · {investigations.length}</summary>
      <p>Суммы могут пересекаться. Изменение расходов не означает убыток или гарантированную экономию.</p>
      {investigations.map(f=><div key={f.id} className="mt-3">
        <b>{{confirmed:'Не возмещено',change:'Изменение',signal:'Требует проверки'}[f.level]} · {f.amount?money(f.amount):'Сумма не подтверждена'}</b>
        <p>{f.title}{f.sku&&!f.title.includes(f.sku)?' · '+f.sku:''}</p>
        <p>{f.detail}</p>
        <p className={styles.caption}>Источник: {f.ref}</p>
        <button className="underline" onClick={()=>go(f.tab)}>Перейти к проверке →</button>
      </div>)}
    </details>}
    <Restore239 {...restore(reports,values,investigations)}/>
    <Board250 summary={summary} values={values} snapshot={s}/>
  </section>
}
