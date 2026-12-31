import {formatDriverMoney} from '@/lib/native-finance/money'

export type Timing={order:string|null;arrival:string|null;lead:number|null;count:number;reason:string}
export type CalendarLine={name:string;id:string;qty:number;spent:number;timing?:Timing}
const rub=(n:number)=>formatDriverMoney(BigInt(n))
const date=(d:string)=>d.split('-').reverse().join('.')

export function Calendar210({lines}:{lines:CalendarLine[]}){
  const dated=new Map<string,CalendarLine[]>()
  const pending:CalendarLine[]=[]
  for(const row of lines){
    const t=row.timing
    if(!t?.order||!t.arrival||t.lead===null||t.count<2){pending.push(row);continue}
    const group=dated.get(t.order)??[]
    group.push(row)
    dated.set(t.order,group)
  }
  const total=(group:CalendarLine[])=>rub(group.reduce((sum,r)=>sum+r.spent,0))
  return <section data-calendar210 className="space-y-2 border-t py-3 tabular-nums">
    <h3 className="text-xl font-semibold">Календарь закупок</h3>
    <p>По остаткам на конец отчёта. Срок — от заказа до доступности товара. Суммы относятся к дате заказа, не к дате оплаты.</p>
    {!lines.length&&<p>Пока нет закупок в пределах бюджета.</p>}
    {[...dated.keys()].sort().map(day=>{
      const group=dated.get(day)!
      return <div key={day} className="border-t py-2 space-y-1">
        <h4 className="flex flex-wrap justify-between font-semibold"><span>Заказать до {date(day)} включительно</span><span>{total(group)}</span></h4>
        {group.map(r=><p key={r.id}>{r.name} · {r.qty} шт. на {rub(r.spent)} · нужно к {date(r.timing!.arrival!)} · срок {r.timing!.lead} дн. по {r.timing!.count} партиям. {r.timing!.reason}</p>)}
      </div>
    })}
    {pending.length>0&&<div className="border-t py-2 space-y-1">
      <h4 className="font-semibold">Без даты · {total(pending)} в плане</h4>
      {pending.map(r=><p key={r.id}>{r.name} · {r.qty} шт. на {rub(r.spent)}. {r.timing?.reason||'Нужны даты заказа и доступности по двум завершённым партиям.'}</p>)}
    </div>}
  </section>
}
