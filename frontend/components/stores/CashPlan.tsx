import {useState,useMemo} from 'react'
import {rolling} from '@/lib/native-finance/rolling'
import {stamp} from '@/lib/native-finance/stock-calendar'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

type Args=Parameters<typeof rolling>
const z=BigInt(0)
export function CashPlan({rows,opening,reserve}:{rows:Args[0];opening:bigint;reserve:bigint}){
  const [delay,set]=useState(7)
  const model=useMemo(()=>rolling(rows,opening,reserve,delay),[rows,opening,reserve,delay])
  if(!model)return <p>План на 90 дней недоступен. Сверьте платежи, условия финансирования, сроки выплат и недельные лимиты.</p>
  const {own,debt,replay,normal,loan,advantage,feeLimit,withdrawal,shifts}=model
  const date=(n:number)=>stamp(rows[0].data.asOf,n)
  return <section aria-label="Пересчёт на 90 дней" className={styles.contour+' mb-3 space-y-3 text-sm'}>
    <div className="flex flex-wrap justify-between gap-2">
      <h2 className="text-xl font-semibold">Деньги и поставки · 90 дней</h2>
      <label>Задержка выплат <select className="border rounded bg-transparent px-2" value={delay} onChange={e=>set(Number(e.target.value))}>
        {[0,7,14,21].map(n=><option className="text-black" key={n} value={n}>{n} дн.</option>)}</select></label>
    </div>
    <p>Альтернатива разовой закупке, не дополнение к ней. Бюджет на старте {rub(opening)}, резерв {rub(reserve)}.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="border rounded p-3">Выплаты по графику<p className="text-xl">Вклад {rub(normal.gain,true)}</p>Минимум денег {rub(normal.low)}</div>
      <div className="border rounded p-3">Тот же план с задержкой<p className="text-xl">Минимум {rub(replay.low)}</p>{replay.first?'Ниже резерва с '+date(replay.first):'Резерв сохранён'}</div>
      <div className="border rounded p-3">После пересчёта без займа<p className="text-xl">{own.first?'План не проходит':'Вклад '+rub(own.gain,true)}</p>Минимум денег {rub(own.low)}</div>
    </div>
    {own.first?<p>Не подтверждать закупки: с {date(own.first)} нарушен резерв. Не хватает {rub(reserve-own.low)}.</p>:<>
      <p><b>{own.orders.length?'Первый заказ '+date(own.orders[0].day)+' · '+own.orders[0].items.join(', ')+' · '+rub(own.orders[0].spend):'Отложить закупки.'}</b>
      {' '}При этих условиях можно вывести сейчас до {rub(withdrawal!)} без снижения резерва. Перед каждой оплатой проверьте фактическое поступление.</p>
      <p>{own.move?'Для этого варианта использовать отсрочку: ':'Перенос не требуется. '}{shifts.map(e=>'Доступно без доплаты: '+rub(-BigInt(e.amount))+' с '+date(e.day)+' на '+date(e.until)).join('; ')}</p>
      <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['Горизонт','Партий','Закупки','Получено от партий','Вклад','Деньги на конец'].map(s=><th key={s}>{s}</th>)}</tr></thead>
        <tbody>{own.windows.map(w=><tr key={w.day} className="border-t"><td className="py-2">{w.day} дн. · {date(w.day)}</td><td>{w.count}</td>
          <td>{rub(w.spend)}</td><td>{rub(w.recycled)}</td><td>{rub(w.gain,true)}</td><td>{rub(w.cash)}</td></tr>)}</tbody></table></div>
    </>}
    <div className="border-t pt-2">
      <b>Сравнение с займом · {rub(BigInt(loan.principal))} до {date(loan.due)}</b>
      <p>Полная плата {rub(BigInt(loan.fee))}. {debt.first?'Резерв нарушен, заём не подходит.':own.first?'Нет выполнимой базы на своих деньгах.':
        'Вклад после платы '+rub(debt.gain,true)+' · разница к своим деньгам '+rub(advantage,true)+'. '+(feeLimit>z?'Предел платы за этот план '+rub(feeLimit)+'. ':'Положительной допустимой платы нет. ')+(advantage>z?'Сценарий с займом даёт больший вклад.':'Сохранить собственное финансирование.')}</p>
    </div>
    <details><summary className="cursor-pointer">Календарь заказов без займа · {own.orders.length}</summary>
      {own.orders.map(o=><p key={o.day}>{date(o.day)} · {o.items.join(' / ')} · оплата {rub(o.spend)} · вклад {rub(o.gain,true)}</p>)}</details>
    <p>Накопительно, до налогов. Закупки по неделям только на ожидаемый дефицит. Спрос и цены постоянны. Выручка новых партий доступна после выплаты, расходы раньше поступлений. Заём погашается целиком. Это сценарий, а не гарантия.</p>
  </section>
}
