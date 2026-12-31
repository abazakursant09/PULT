import {fields233,type Finance233} from '@/lib/native-finance/finance233'
import {formatDriverMoney} from '@/lib/native-finance/money'

const money=(n:number)=>formatDriverMoney(BigInt(n))
export function FinanceInputs233({edit,update}:{edit:Record<string,string>;update:(patch:Record<string,string>)=>void}){
  const on=edit.finance==='yes'
  return <div data-finance233 className="space-y-2 border-t pt-2">
    <label className="font-semibold"><input type="checkbox" checked={on} onChange={e=>update({finance:e.target.checked?'yes':'no'})}/> Учитывать стоимость денег и обязательные платежи</label>
    {on&&<details open={!edit.slack233}>
      <summary className="cursor-pointer">Условия закупки и движения денег</summary>
      <p>День 0 — сегодня. Укажите один предстоящий платёж и одно поступление сверх уже учтённых заказов. При совпадении дат платёж идёт первым. Для отсутствующих сумм и дат введите 0.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(fields233).filter(([key])=>edit.calendar!=='yes'||!['reserve233','bills233','billDay233','receipts233','receiptDay233'].includes(key)).map(([key,label])=><label key={key} className="grid gap-1">{label}
          <input className="border rounded px-2 py-1 w-32" name={key} inputMode="decimal" value={edit[key]??''} onChange={e=>update({[key]:e.target.value})}/>
        </label>)}
      </div>
      <p>Срок ожидания — сколько дней можно отложить заказ без дефицита с учётом доставки. Ставка, сроки и хранение общие для выбранной закупки.</p>
    </details>}
  </div>
}
export function FinanceResult233({f,dated}:{f:Finance233;dated?:boolean}){
  return <section data-result233 className="space-y-2 border-t pt-3">
    <h3 className="text-base font-semibold">Финансовый план · на {f.days} дн.</h3>
    <p><b>Безопасный лимит: {money(f.safe.limit)}</b>{!dated&&(' · минимум денег на '+f.safe.day+'-й день')} · до ограничений план был на {money(f.before.cost)}</p>
    {f.safe.gap>0&&<p role="alert">Даже без закупки не хватает {money(f.safe.gap)}. Проверьте сроки платежей и резерв.</p>}
    {f.plan.cost>0?<><p>При предоплате в обороте занято {money(f.plan.cost)} · стоимость денег {money(f.carry.interest)} · хранение {money(f.carry.storage)}</p>
      <p><b>Результат после расходов: {money(f.net)}</b> · доходность на рубль закупки: {f.roi??'—'}%</p>
      <p>Максимизируем сумму прибыли, при равенстве — доходность. Хранение считаем на весь объём за весь срок.</p>
      <div className="border-t pt-2">
        <b>Оплата · сравнение на одном заказе</b>
        {f.terms.map((t,i)=><p key={i}>{t.label}: сейчас {money(t.now)} · через {f.delay} дн. {money(t.later)} · наценка {money(t.fee)} · стоимость денег {money(t.interest)} · всего без хранения {money(t.total)}</p>)}
        <p>Минимальные затраты: {f.terms[0].label}. Разница с предоплатой: {money(f.plan.cost+f.carry.interest-f.terms[0].total)}. Наценка оплачивается дополнительно к отложенной сумме. Лимит рассчитан для предоплаты.</p>
      </div></>:<p>Новых закупок в пределах лимита и целевой прибыли нет.</p>}
    {f.dates.map((d,i)=><p key={i}>{d.supplier} · {d.article} · через {d.days} дн. прогноз {money(d.next)} вместо {money(d.current)}. За {d.qty} ед. с учётом хранения и денег: {!d.canWait?'ждать нельзя — риск дефицита':d.benefit>0?'раньше дешевле на '+money(d.benefit):d.benefit<0?'позже дешевле на '+money(-d.benefit):'затраты равны'}. Сценарий по цене товара, не одобрение заказа.</p>)}
    {f.tiers.map((t,i)=><p key={i}>{t.supplier} · {t.article} · {t.qty} → {t.threshold} ед. · скидка на исходное количество {money(t.discount)} · изменение платежа {money(t.extra)} · эффект {money(t.benefit)} без продажи излишка.</p>)}
    {!f.tiers.length&&<p>Нет подходящей следующей оптовой ступени для сравнения.</p>}
  </section>
}
