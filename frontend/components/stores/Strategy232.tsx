import type {Review} from '@/lib/native-finance/strategy232'
import {formatDriverMoney} from '@/lib/native-finance/money'

const money=(n:number)=>formatDriverMoney(BigInt(n))
const rate=(n:number|null)=>n===null?'мало данных':n+'%'
export function Strategy232({review:r,toggle}:{review:Review;toggle:(mode:string)=>void}){
  return <section data-strategy232 className="space-y-2 border-t pt-3">
    <h3 className="text-base font-semibold">Стратегия закупок · циклов: {r.count} · закрытых заказов: {r.closed}</h3>
    <p>История этого браузера. Для оценки риска нужны минимум три наблюдения. Проценты — частота случаев в заказах, не гарантия.</p>
    {r.risks.map(s=><p key={s.name}><b>{s.name} · заказов: {s.orders}</b> · опоздания: {rate(s.late)} (со сроком: {s.dated}) · недостача: {rate(s.short)} · брак: {rate(s.bad)}</p>)}
    {r.choices.map((c,i)=><p key={i}>{c.supplier} · {c.article} · сейчас {money(c.current)}, оценка через {c.days} дн. — {money(c.next)}. {c.effect>0?'Покупка сейчас дешевле по прогнозу на ':c.effect<0?'Ожидание дешевле по прогнозу на ':'Разница: '}{money(Math.abs(c.effect))} за {c.qty} ед. до хранения и стоимости денег.</p>)}
    {!r.choices.length&&<p>Для прогноза нужны три сопоставимые даты покупки и актуальное предложение на нужный объём.</p>}
    {r.warnings.map(w=><p key={w}>{w}</p>)}
    {r.mix&&<div>
      <b>Разделить закупку: {r.mix.shares.map(s=>s.name+' '+s.percent+'%').join(' · ')}</b>
      <p>Доли по стоимости товаров. Разница ожидаемой прибыли к лучшему плану: {money(r.mix.plan.gain-r.best.gain)}.</p>
      <button className="decision-tool" onClick={()=>toggle(r.split?'best':'split')}>{r.split?'Вернуть максимум прибыли':'Выбрать распределение'}</button>
    </div>}
    {!r.mix&&r.requested&&<button className="decision-tool" onClick={()=>toggle('best')}>Разделение недоступно · сбросить выбор</button>}
    {r.fallback.map(f=><div key={f.name}><b>Если откажет {f.name}:</b> {f.alternative?
      f.alternative.orders.map(o=>o.name+' ('+o.lines.map(l=>l.article+' × '+l.qty).join(', ')+')').join(' + ')+' · всего '+money(f.alternative.cost)+' · изменение прибыли '+money(f.alternative.gain-r.plan.gain)
      :'полной замены нет. Не покрыто в резервном плане: '+f.missing+' ед.'}</div>)}
    {r.results.length>0&&<details data-effect232><summary className="cursor-pointer">Проверка прошлых рекомендаций · {r.results.length}</summary>
      {r.results.map((e,i)=><p key={i}>{e.date} · {e.name} · план {money(e.expected)} · {e.actual===null||e.difference===null?'факт несопоставим или претензия открыта':
        'факт '+money(e.actual)+' · отклонение '+money(e.difference)+' · '+(e.saving===null?'нет равнозначной базы':'разница с резервным предложением '+money(e.saving))}</p>)}
      <p>Сравниваем затраты на одинаковый годный объём. Резервное предложение — расчётная альтернатива, не подтверждённая экономия.</p>
    </details>}
  </section>
}
