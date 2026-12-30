'use client'

import {useState} from 'react'
import {campaignContribution,type CampaignProof} from '@/lib/native-finance/campaign-contribution'
import {skuMoneyCents} from '@/lib/native-finance/money'

export default function NativeFinanceCampaignContribution({rows}:{rows:CampaignProof[]}) {
  const [costs,setCosts]=useState<Record<string,string>>({})
  const costKey=(row:CampaignProof,sku:string)=>JSON.stringify([row.period,sku])
  const calculations=rows.map(row=>({row,value:campaignContribution(row,Object.fromEntries(
    row.skus.map(item=>[item.sku,costs[costKey(row,item.sku)]??'']),
  ))}))
  const largestLoss=calculations.filter(item=>item.value&&item.value.cents<BigInt(0)).sort((a,b)=>
    a.value!.cents<b.value!.cents?-1:a.value!.cents>b.value!.cents?1:a.row.id.localeCompare(b.row.id))[0]
  const pending=calculations.filter(item=>!item.value).sort((a,b)=>{
    const left=skuMoneyCents(a.row.spend)??BigInt(0),right=skuMoneyCents(b.row.spend)??BigInt(0)
    return left>right?-1:left<right?1:a.row.id.localeCompare(b.row.id)
  })[0]
  const next=largestLoss??pending
  return <article aria-label="Окупаемость рекламных кампаний">
    <h3 className="l-serif">Окупаемость рекламных кампаний</h3>
    <p>Только связанные выкупы после возвратов. Это финансовый результат связанной группы, а не доказательство, что реклама принесла все эти продажи.</p>
    {next&&<p><b>Что проверить первым:</b> кампания {next.row.id}. {largestLoss?
      'Сверьте рекламное начисление и возвраты по строкам этой кампании, прежде чем менять бюджет.':
      next.row.action}</p>}
    {calculations.map(({row,value})=><section key={JSON.stringify([row.id,row.period])} aria-label={`Кампания ${row.id}`}>
      <p><b>Кампания {row.id}</b> · {row.period}. Рекламный расход: {row.spend}.</p>
      {row.status==='verified'&&<p>Возвраты учтены по {row.cutoff}. Реклама уже вычтена в расчёте R4.</p>}
      {row.skus.map(sku=><div key={sku.sku}>
        <p>SKU {sku.sku}: выкупы после возвратов — {sku.retained}; после расходов площадки, включая рекламу: {sku.afterAds}.</p>
        <label>Себестоимость целого SKU {sku.sku}, ₽ <input inputMode="decimal" maxLength={15}
          value={costs[costKey(row,sku.sku)]??''} onChange={event=>{const amount=event.currentTarget.value;setCosts(old=>({...old,[costKey(row,sku.sku)]:amount}))}}/></label>
      </div>)}
      {value?<p>{value.label}: {value.amount} после расходов и себестоимости.</p>:
        <p>Окупаемость не рассчитана. {row.action}</p>}
      <details><summary>Строки XLSX по кампании</summary><ul>
        {Array.from(new Set([...row.refs,...row.skus.flatMap(item=>item.refs)])).map(ref=><li key={ref}>{ref}</li>)}
      </ul></details>
    </section>)}
    <p>Себестоимость остаётся во вкладке и не входит в CSV.</p>
  </article>
}
