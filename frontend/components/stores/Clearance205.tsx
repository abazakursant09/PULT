import {useState} from 'react'
import {Capital206} from './Capital206'
import {strategy} from '@/lib/native-finance/strategy207'
import {compareSale,inputs} from '@/lib/native-finance/clearance205'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'

export type StockItem={sku:string;extra:number|null;cost:number|null;incoming?:number|null;auto207?:{
  sold:number|null;days:number|null;stock:number|null;needed:number|null;cost:number|null;extra:number|null}}
export function Clearance205({items,order=[]}:{items:StockItem[];order?:string[]}){
  const priority=new Map(order.map((sku,i)=>[sku,i]))
  const candidates=items.filter(x=>x.extra!==null&&Number.isSafeInteger(x.extra)&&x.extra>0)
    .sort((a,b)=>(priority.get(a.sku)??Infinity)-(priority.get(b.sku)??Infinity))
  const [selected,choose]=useState('')
  const item=candidates.find(x=>x.sku===selected)??candidates[0]
  if(!item)return null
  return <details data-clearance className="border-t py-3 space-y-3">
    <summary className="font-semibold cursor-pointer">Распродать остаток или подождать?</summary>
    {order.length>0&&item.sku===order[0]&&item.cost&&<p data-first-stock>Сначала проверьте SKU {item.sku}: в возможном избытке {rub(BigInt(item.cost)*BigInt(item.extra!))} по себестоимости. Это не свободные деньги.</p>}
    {candidates.length>1&&<select aria-label="Товар для распродажи" value={item.sku} onChange={e=>choose(e.target.value)}>
      {candidates.map(i=><option value={i.sku} key={i.sku}>{i.sku}</option>)}
    </select>}
    <Scenario item={item} key={JSON.stringify([item.sku,item.extra,item.cost])}/>
  </details>
}
function Scenario({item}:{item:StockItem}){
  const [fields,set]=useState(()=>inputs.map((_,i)=>i===2&&item.cost&&Number.isSafeInteger(item.cost)?(item.cost/100).toFixed(2).replace('.',','):''))
  const result=compareSale(item.extra!,fields)
  return <>
    {item.auto207&&<p>{strategy(item.auto207.sold,item.auto207.days,item.extra)}</p>}
    <p>SKU {item.sku} · {item.extra} шт. Сравниваем продажу всей партии сейчас и позже по обычной цене. Комиссия и прочие расходы одинаковые.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {inputs.map((label,i)=><label key={label} className="grid gap-1">{label}
        <input inputMode="decimal" className="w-full border rounded-md px-2 py-1 bg-transparent tabular-nums" value={fields[i]}
          onChange={e=>set(fields.map((v,k)=>k===i?e.target.value:v))}/>
      </label>)}
    </div>
    <div aria-live="polite" className="space-y-1 tabular-nums">
      {!result?<p>Заполните все поля, включая нулевые расходы. Цена распродажи не выше обычной, комиссия меньше 100%.</p>:<>
        <p className="font-semibold">{result.preferable?'Скидка выгоднее хранения':result.delta===BigInt(0)?'Результат одинаковый':result.now<BigInt(0)?'Распродажа убыточна':result.delta<BigInt(0)?'Выгоднее подождать':'Цена не снижена'} · разница сейчас против ожидания: {rub(result.delta,true)}</p>
        <p>После указанных расходов: сейчас {rub(result.now)}, позже {rub(result.later)}.</p>
        <p>{result.floor===null?'Нет скидки, которая выигрывает у хранения без убытка.':
          'Минимальная выгодная цена '+rub(result.floor)+' за шт. · скидка не больше '+rub(result.discount!)+' за шт.'}</p>
      </>}
    </div>
    <p>Сценарий на 30 дней. Укажите только затраты на хранение, которых избежите. Спрос не прогнозируется, цены не меняются.</p>
    <Capital206/>
  </>
}
