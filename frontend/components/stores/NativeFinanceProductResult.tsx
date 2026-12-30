'use client'

import {useState} from 'react'
import {skuBasisAction, skuBasisRows, skuVerifiedLogistics,type SkuBasisRow} from '@/lib/native-finance/sku-basis'
import {historicReturnCost, historicReturnSource, refundAmount, returnBasisRows, returnCharges, returnFirstAction, type ReturnBasis} from '@/lib/native-finance/return-basis'
import type {NativeFinancePreview} from '@/lib/native-finance/types'

function Sources({refs}:{refs:string[]}) {
  return <details><summary>Строки XLSX</summary><ul>
    {refs.map((ref,i)=><li key={i}>{ref}</li>)}
  </ul></details>
}

function ProductRow({row,logistics}:{row:SkuBasisRow;logistics:ReturnType<typeof skuVerifiedLogistics>}) {
  return <section aria-label={`Результат SKU ${row.sku}`}>
    <p><b>SKU {row.sku}</b> · {row.realizationLabel}: {row.realization}</p>
    {row.realizationParts&&<p>Продажи: {row.realizationParts.sales}. Возвраты: {row.realizationParts.returns}. Это части реализации, не дополнительные суммы.</p>}
    <p>{row.platformResult&&!row.missing.length
      ? `После подтверждённых расходов площадки, до себестоимости: ${row.platformResult}.`
      : 'Результат после расходов площадки не подтверждён.'}</p>
    <p>Что проверить: {skuBasisAction(row)}</p>
    {row.missing.length>1&&<ul>{row.missing.slice(1).map((text,i)=><li key={i}>{text}</li>)}</ul>}
    <Sources refs={row.refs}/>
    {row.platformResult&&!row.missing.length&&row.expenseAudit?.status==='verified'&&<details>
      <summary>Проверенные расходы площадки</summary>
      {row.expenseAudit.lines.map(line=><div key={line.label}><p>{line.label}: {line.amount}.
        {line.counted?' Сверено до копейки.':' Уже учтено в реализации; повторно не вычитаем.'}</p>
        <Sources refs={line.refs}/>
      </div>)}
    </details>}
    {logistics&&<div>
      <p>После подтверждённой логистики: {logistics.after}. Прямая: {logistics.forward}. Обратная: {logistics.reverse}.</p>
      <p>Это подытог до других расходов и себестоимости. {logistics.action}</p>
      <Sources refs={logistics.refs}/>
    </div>}
    {row.costBlocked&&<p>{row.costBlocked}</p>}
  </section>
}

function Returns({basis}:{basis:ReturnBasis}) {
  const [prices,setPrices]=useState<Record<string,string>>({})
  const rows=returnBasisRows(basis)
  return <article aria-label="Возвраты по товарам">
    <h3 className="l-serif">Возвраты по товарам</h3>
    <p>{basis.note}</p>
    {rows.length>0&&<details><summary>Показать возвраты ({rows.length})</summary>
      {rows.map(row=>{
        const sale=historicReturnSource(row), price=sale?prices[sale.key]??'':''
        const cost=historicReturnCost(row,price), amount=refundAmount(row), charges=returnCharges(row)
        return <section key={row.key} aria-label={`Возврат SKU ${row.sku}`}>
          <p><b>SKU {row.sku}</b> · {row.period}</p>
          <p>{amount?`${row.amountLabel}: ${amount}`:'Сумма денежного возврата не подтверждена.'}</p>
          {charges.map((charge,i)=><div key={i}><p>{charge.label}: {charge.amount}</p><Sources refs={charge.refs}/></div>)}
          <p>Что проверить: {returnFirstAction(row)}</p>
          <Sources refs={row.refs}/>
          {sale&&<details className="no-print"><summary>Уточнить себестоимость исходной продажи</summary>
            <p>Дата продажи: {sale.day}. Возвращено SKU: {sale.units}. Не подставляйте текущую цену. Ввод хранится только до замены расчёта.</p>
            <label>Себестоимость одного SKU на дату продажи, ₽ <input inputMode="decimal" maxLength={15}
              value={price} onChange={event=>{const value=event.currentTarget.value;setPrices(old=>({...old,[sale.key]:value}))}}/></label>
            {price&&!cost&&<p>Укажите известную себестоимость целого SKU на дату исходной продажи.</p>}
            {cost&&<p>Себестоимость возвращённых единиц на дату продажи: {cost}. Это не подтверждённый убыток или пополнение остатка.</p>}
          </details>}
        </section>
      })}
    </details>}
  </article>
}

export default function NativeFinanceProductResult({result}:{result:NativeFinancePreview}) {
  const basis=result.skuBasis, rows=skuBasisRows(basis)
  return <>
    {basis&&<article aria-label="Результат по товарам">
      <h3 className="l-serif">Результат по товарам</h3>
      {basis.period&&<p>{basis.period}</p>}
      {basis.note&&!rows.some(row=>row.missing.includes(basis.note!))&&<p>{basis.note}</p>}
      {rows.length>0?<details open={rows.length===1}><summary>Показать товары ({rows.length})</summary>
        {rows.map(row=><ProductRow key={row.sku} row={row} logistics={skuVerifiedLogistics(basis.period,row,result.skuLogistics)}/>)}
      </details>:<p>Недостаточно подтверждённых строк для расчёта по товару.</p>}
    </article>}
    {result.returnBasis&&<Returns basis={result.returnBasis}/>}
  </>
}
