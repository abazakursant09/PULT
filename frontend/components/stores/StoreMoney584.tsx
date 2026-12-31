import type {Insight} from '../../lib/native-finance/types250'
import {formatDriverMoney as rub} from '../../lib/native-finance/money'

type Props = {
  store:string
  period:string
  summary:Insight
  profits:Insight[]
  expenses:Insight[]
  charges:Insight[]
}

export function StoreMoney584({store,period,summary,profits,expenses,charges}:Props){
  const fact=(r:Insight)=>r.store===store&&r.status==='fact'&&typeof r.amount==='bigint'
  const sourced=(r:Insight)=>fact(r)&&!!r.detail.split(' Источник: ')[1]?.trim()
  const local=profits.filter(r=>r.store===store)
  const profit=local.length===1&&fact(local[0])&&!local[0].sku&&local[0].detail.startsWith(period+' · ')?local[0]:null
  const ready=fact(summary)&&!summary.sku
  const expense=['Доставка','Реклама'].map(title=>expenses.find(r=>r.title===title&&
    !r.sku&&sourced(r)&&r.detail.startsWith(period+':'))).find(Boolean)
  // Section 84 is per SKU. Never add these rows or present one as a store total.
  const charge=charges.find(r=>r.sku&&sourced(r)&&
    r.detail.split(' Источник: ')[0].split('\n').at(-1)?.startsWith(period+' · ')&&
    charges.filter(c=>c.store===store&&c.sku===r.sku).length===1)
  const metric=ready?summary:expense??charge
  const label=ready?'Вклад товаров':expense?expense.title+' · расход по XLSX':
    charge?'Начислено по SKU '+charge.sku:''
  return <>
    {label&&<small className="block break-words">{label}</small>}
    <strong className="block text-xl tabular-nums">{metric?rub(metric.amount!):'Нужны данные'}</strong>
    {ready&&profit&&profit.amount!<=summary.amount!?
      <small className="block">Прибыль магазина после общих расходов: {rub(profit.amount!)}</small>:
      <small className="block">Прибыль пока не рассчитана</small>}
  </>
}
