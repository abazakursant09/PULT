import {useState} from 'react'
import {skuUnitPrice,formatDriverMoney as rub} from '@/lib/native-finance/money'

const labels=['На счёте с поступлениями, ₽','Неприкосновенный резерв, ₽','Предстоящие платежи, ₽','Уже получено от распродажи после затрат, ₽','Закупка одной единицы, ₽','Ожидаемая прибыль за штуку, ₽','Подтверждённая потребность, шт.']
export function Capital206(){
  const [values,set]=useState(()=>labels.map(()=>''))
  const [balance,reserve,due,received,cost,gain]=values.slice(0,6).map(skuUnitPrice)
  const limit=/^\d{1,9}$/.test(values[6])?BigInt(values[6]):null
  const zero=BigInt(0)
  const free=balance!==null&&reserve!==null&&due!==null?balance-reserve-due:null
  const budget=free===null||received===null?null:free<zero?zero:free<received?free:received
  const units=budget!==null&&cost&&gain&&limit!==null?(budget/cost<limit?budget/cost:limit):null
  return <details data-reinvest className="border-t py-2 space-y-2">
    <summary className="font-semibold cursor-pointer">Сколько вернуть в закупку?</summary>
    <p>Одна следующая закупка. Укажите поступление, уже включённое в остаток счёта. Прогноз продажи не входит в бюджет.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {labels.map((label,i)=><label key={label} className="grid gap-1">{label}
        <input inputMode="decimal" className="w-full border rounded-md px-2 py-1 bg-transparent tabular-nums" value={values[i]}
          onChange={e=>set(values.map((v,k)=>k===i?e.target.value:v))}/>
      </label>)}
    </div>
    <div aria-live="polite">
      {free!==null&&free<zero&&<p>До покрытия обязательств не хватает {rub(-free)}. Закупку отложить.</p>}
      {budget===null?<p>Для бюджета заполните первые четыре поля, включая нулевые суммы.</p>:<p>Доступно из распродажи: {rub(budget)}.</p>}
      {budget!==null&&budget>zero&&(units===null?<p>Проверьте цену закупки, положительную прибыль и потребность.</p>:
        <p>Можно закупить {String(units)} шт. на {rub(units*cost!)}. Остаток {rub(budget-units*cost!)}. Ожидаемая прибыль {rub(units*gain!,true)}.</p>)}
    </div>
  </details>
}
