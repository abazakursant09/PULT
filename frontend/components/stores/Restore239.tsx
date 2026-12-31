import {formatDriverMoney as money} from '@/lib/native-finance/money'
import type {restore} from '@/lib/native-finance/restore239'
import {Guard240} from './Guard240'

const markets:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
export function Restore239({plans,claims,missing}:ReturnType<typeof restore>){
  const lead=plans[0]
  return <details data-restore239>
    <summary className="cursor-pointer font-medium">Как восстановить прибыль{lead?.best?.gain?' · '+lead.sku+' · до '+money(lead.best.gain):''}</summary>
    {plans.length>0&&<p className="mt-2">Сравнение при прежнем объёме текущего периода. Выберите один вариант на товар. Это расчёт вклада до налогов и постоянных расходов, не прогноз спроса.</p>}
    {plans.map(({id,shop,sku,row,after,best,ordered})=><div key={id} className="my-3 space-y-1" data-plan239>
      <b>{markets[shop.market]??shop.market} · {shop.label} · {sku}</b>
      <p>Вклад сейчас: {money(after)}{best?.gain!=null?' → '+money(after+best.gain)+' при выполнении условий':''}</p>
      <Guard240 key={JSON.stringify([shop.costScope,shop.revision,shop.periods])} shop={shop} row={row} options={ordered}/>
      {best&&<p><b>Максимум при том же объёме: {best.title}</b> · {money(best.gain!,true)}</p>}
      {ordered.map(o=><div key={o.kind}>
        {o!==best&&<b>{o.title}{o.gain!=null&&o.gain>0n?' · '+money(o.gain,true):''}</b>}
        <p>{o.detail}</p>
      </div>)}
      <p>Периоды: {shop.periods.join(' → ')}</p>
    </div>)}
    {claims.map(c=><div key={c.id} className="my-3">
      <b>{c.title}</b>
      {c.scenario&&<p>{c.scenario.title} · {c.scenario.detail}</p>}
      <details><summary className="cursor-pointer">Черновик обращения · не отправлен</summary>
        <textarea readOnly aria-label={'Обращение: '+c.title} className="w-full bg-transparent border rounded p-2" rows={8} value={c.text} onFocus={e=>e.currentTarget.select()}/>
      </details>
    </div>)}
    {!!missing.length&&<details><summary className="cursor-pointer">Чего не хватает для расчёта · {missing.length}</summary>{missing.map(m=><p key={m}>{m}</p>)}</details>}
    {!plans.length&&!claims.length&&<p>Пока нет подтверждённых оснований предложить сумму восстановления.</p>}
  </details>
}
