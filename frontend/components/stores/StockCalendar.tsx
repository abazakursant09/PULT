import {build,stamp} from '@/lib/native-finance/stock-calendar'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

const zero=BigInt(0)
const names:Record<string,string>={sale:'Распродать',move:'Переместить и продать',return:'Вернуть поставщику'}
export function StockCalendar({report,start,reserve}:{report:ReturnType<typeof build>;start:string;reserve:bigint}){
  if(!report)return <p>Для календаря уточните сроки производства, доставки и приёмки, дату поступления товара в пути и возраст запасов.</p>
  const {cash,lines,windows}=report
  const date=(day:number)=>stamp(start,day)
  const aged=lines.filter(l=>l.surplus>0)
  const funds=aged.reduce((n,l)=>n+(l.best?.cash??zero),zero)
  return <>
    <section className={styles.contour+' mb-3 space-y-3 text-sm'} aria-label="Календарь запасов">
      <h2 className="text-xl font-semibold">Запасы и деньги · ближайшие 30 дней</h2>
      {!cash?<p>Нет полного календаря подтверждённых платежей или данные расходятся. Денежный остаток не рассчитан.</p>:<>
        <p className="font-semibold">{cash.firstGap?'Не оплачивайте весь план: '+date(cash.firstGap)+' денег не хватит. Максимальный дефицит '+rub(-cash.low)+'.':
          cash.firstReserve?'План затронет резерв.':'Подтверждённые платежи укладываются в бюджет.'}</p>
        {!!cash.firstReserve&&<p>Ниже резерва с {date(cash.firstReserve)}. Чтобы его сохранить, перенесите платежи или обеспечьте ещё {rub(reserve-cash.low)} до списаний.</p>}
        <p>Старт — введённый бюджет. Полная предоплата при заказе. Внутри дня списания раньше поступлений. Продажи по прогнозу не включены.</p>
        <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['Дата','Закупки','Другие списания','Поступит','Минимум','К концу дня'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{cash.calendar.filter(d=>d.buys+d.debit+d.credit>zero).map(d=><tr key={d.day} className="border-t">
            <td>{date(d.day)}</td>{[d.buys,d.debit,d.credit,d.trough,d.balance].map((v,i)=><td key={i} className="py-1">{rub(v)}</td>)}</tr>)}</tbody></table></div>
      </>}
      <div className="grid gap-3 sm:grid-cols-3">{windows.map(w=><div key={w.day} className="border rounded p-3">
        <b>{w.day} дней · до {date(w.day)}</b>
        <p>Под риском без закупки: {rub(w.risk)}</p>
        <p>Останется под риском: {rub(w.left)}</p>
        <p>Эффект партии: {rub(w.net,true)}</p>
        <p>{w.urgent?'Сверить дефицит: '+w.urgent.r.market+' · '+w.urgent.r.sku+', '+w.urgent.lost[w.day]+' ед.':'Проверить приёмку партии.'}</p>
      </div>)}</div>
      <p>Накопительно, не складывать. Считаем упущенный положительный вклад, не выручку. Одна недельная закупка, без следующих поставок. Эффект за вычетом отправки, до налогов.</p>
      <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['Площадка · SKU','Запас защиты','Срок, дни','Заявка до','Без товара','Первый недобор','План приёмки'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{lines.map(l=><tr className="border-t" key={l.r.id}>
          <td className="py-1">{l.r.market} · {l.r.sku}</td><td>{l.buffer}</td>
          <td>{l.t.production} + {l.t.shipping} + {l.t.intake}</td>
          <td>{l.r.hold?'Сверка':!l.trigger?'За горизонтом':l.due<1?'Срочно':date(l.due)}</td>
          <td>{l.empty?date(l.empty):'За горизонтом'}</td><td>{l.firstMiss?date(l.firstMiss):'Нет'}</td>
          <td>{l.arrival?date(l.arrival)+' · '+l.qty+' ед.':'—'}</td></tr>)}</tbody></table></div>
      <p>Даты дефицита — без новой закупки, с учётом товара в пути. Равномерный недельный спрос. Запас защиты — одно стандартное отклонение на срок производства, доставки и приёмки.</p>
    </section>
    <section aria-label="Залежалые остатки" className={styles.contour+' mb-3 space-y-3 text-sm'}>
      <h2 className="text-xl font-semibold">Старый запас · можно высвободить {rub(funds)}</h2>
      <p>Только возрастной запас сверх спроса на 30 дней и защиты. В сумме — один вариант на позицию при выполнении условий. Это поступления за вычетом затрат, не прибыль.</p>
      {!aged.length&&<p>Подтверждённого излишка нет.</p>}
      {aged.map(l=><div className="border-t py-2" key={l.r.id}>
        <b>{l.r.market} · {l.r.sku} · от {l.t.ageDays} дней · {l.surplus} ед.</b>
        <p>Оставить: {rub(l.hold)} за хранение на 30 дней. {l.best?'Проверить: '+names[l.best.key].toLowerCase()+'.':'Нет подтверждённого преимущества другого варианта.'}</p>
        <div className="grid gap-3 sm:grid-cols-3">{l.options.map(o=><div key={o.key} className="border rounded p-2">
          <b>{names[o.key]} · {o.units} ед.</b><p>К {date(o.days)}: {rub(o.cash)}</p>
          <p>К хранению: {rub(o.gain,true)}</p></div>)}</div>
      </div>)}
      <p>Сравнение с хранением по себестоимости за вычетом платы за 30 дней. Варианты без подтверждённых условий пропущены.</p>
    </section>
  </>
}
