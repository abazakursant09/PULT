import {active,localDay} from '@/lib/native-finance/control229'
import {claims} from '@/lib/native-finance/claims229'
import type {Record228} from '@/lib/native-finance/ledger228'
import type {Live} from '@/lib/native-finance/types229'
import {rubles} from '@/lib/native-finance/conditions228'
import {formatDriverMoney} from '@/lib/native-finance/money'

const money=(v:number)=>formatDriverMoney(BigInt(v))
const style='border rounded px-2 py-1 w-36'
export function Delivery229({entry,save}:{entry:Record228;save:(fn:()=>Live)=>void}){
  const live=active(entry)?entry:null
  const claim=live&&claims(live)
  const today=localDay()
  const schedule=(entry as Record228&{schedule234?:{date:string;amount:number}[]}).schedule234
  return <form data-delivery229 className="space-y-2 pt-2" key={JSON.stringify(entry)} onSubmit={event=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const read=(k:string)=>String(form.get(k)??'')
    save(()=>({
      ...entry,date:read('date'),due:read('due')||null,closed:read('closed')||null,
      schedule234:read('schedule').trim()?read('schedule').trim().split(/\r?\n/).map(line=>{
        const [date,...value]=line.trim().split(/\s+/)
        return {date,amount:rubles(value.join(''))}
      }):undefined,
      paid:rubles(read('paid')),bad:entry.order.lines.map((_,i)=>Number(read('bad'+i))),
      received:entry.order.lines.map((_,i)=>Number(read('received'+i)))
    }))
  }}>
    <p>{live?'Укажите итоговые суммы и количества с начала заказа.':'Черновик не влияет на бюджет. Подтвердите только фактически оформленный заказ.'}</p>
    <div className="flex flex-wrap gap-3">
      <label className="grid">Дата заказа<input required type="date" name="date" max={today} defaultValue={entry.date} className={style}/></label>
      <label className="grid">Обещанная дата<input type="date" name="due" defaultValue={live?.due??''} className={style}/></label>
      <label className="grid">Оплачено, ₽<input required inputMode="decimal" name="paid" defaultValue={((live?.paid??0)/100).toFixed(2)} className={style}/></label>
      <label className="grid">Закрыто по факту<input type="date" name="closed" max={today} defaultValue={live?.closed??''} className={style}/></label>
    </div>
    {entry.order.lines.map((l,i)=><div key={i} className="flex items-center flex-wrap gap-3">
      <b>{l.product} · заказано {l.qty} {l.unit}</b>
      <label>Получено <input required type="number" className="border rounded px-2 w-20" min={0} max={l.qty} name={'received'+i} defaultValue={entry.received[i]}/></label>
      <label>Из них брак <input required type="number" className="border rounded px-2 w-20" min={0} max={l.qty} name={'bad'+i} defaultValue={live?.bad[i]??0}/></label>
    </div>)}
    <p>Закрывайте поставку, когда больше не ждёте товар. Тогда остаток станет недостачей.</p>
    <details><summary className="cursor-pointer">График оплаты поставщику</summary>
      <label>Все платежи по заказу, включая аванс, по одному на строку: дата и сумма в рублях
        <textarea name="schedule" className="block border rounded p-2" placeholder="2026-12-31 150,00" defaultValue={schedule?.map(p=>p.date+' '+(p.amount/100).toFixed(2)).join('\n')??''}/>
      </label>
      <p>Без графика весь долг резервируется сегодня. Оплаченная сумма погашает первые платежи.</p>
    </details>
    <button type="submit" className="decision-tool">{live?'Сохранить приёмку':'Подтвердить заказ'}</button>
    {claim&&<p><b>В пути: {claim.pending} · недостача: {claim.short} · брак: {claim.bad} · к сверке: {money(claim.amount)}</b>
      {claim.amount>0&&' — сверьте с накладной и запросите замену или возврат денег.'}</p>}
  </form>
}
