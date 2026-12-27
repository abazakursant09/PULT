import {logisticsGrowthView} from './logistics-growth'
import {formatDriverMoney as money, roundDriverDivision as round, skuMoneyCents} from './money'
import {skuBasisRows,skuBasisAction} from './sku-basis'
import type {NativeFinancePreview} from './types'

const zero=BigInt(0)
function percent(delta:bigint,base:bigint){
  const points=round(delta*BigInt(10000),base)
  const n=points<zero?-points:points
  return (points<zero?'−':points>zero?'+':'')+String(n/BigInt(100))+','+String(n%BigInt(100)).padStart(2,'0')+'%'
}

// 388: scenarios and dependence. Use only the admitted projection; no local file reader.
export function ownerReview(data:NativeFinancePreview){
  if(data.documentReview && (!data.documentReview.documents.some(d=>d.status==='accepted') ||
    data.documentReview.documents.some(d=>d.status!=='accepted' && d.status!=='duplicate')))return []
  const sections=[]
  const g=logisticsGrowthView(data.logisticsGrowth)
  if(g?.period&&!g.conflict){
    const lines=(g.total?[g.total]:g.rows).flatMap(row=>{
      const {beforeCents:a,afterCents:b}=row
      if(a<=zero||b<zero)return []
      const parts=row.detail
        ? 'Число операций: '+row.detail.volume+'; средний расход: '+row.detail.average+
          '. При нынешнем количестве и прежнем среднем расход составил бы '+
          row.detail.baseline+'. Это не тариф.'
        : 'Разделить объём и цену нельзя без количества однотипных операций.'
      const sensitivity=b>zero
        ? ' Если расход на эту статью снизится на 10%, при прочих равных останется на '+money(b-round(b*BigInt(9),BigInt(10)))+' больше.'
        : ''
      return [{label:row.label,amount:percent(b-a,a),refs:row.refs,
        detail:money(a)+' → '+money(b)+' ('+money(b-a,true)+'). '+parts+sensitivity,
        role:'Сценарий, не дополнительное начисление'}]
    })
    if(lines.length)sections.push({key:'owner-logistics',title:'Как изменились расходы на доставку',
      period:g.period,action:g.action||g.emptyAction,note:'Процент — изменение к прошлому периоду. Сценарий не обещает экономию. '+g.note,lines})
  }
  const basis=data.skuBasis
  if(!basis?.period||!basis.rows.length)return sections
  const rows=skuBasisRows(basis)
  if(rows.length!==basis.rows.length)return sections
  const negative=rows.flatMap(row=>{
    const value=skuMoneyCents(row.platformResult)
    return value!==null&&value<zero&&!row.missing.length?[{row,value}]:[]
  }).sort((a,b)=>a.value===b.value?a.row.sku.localeCompare(b.row.sku):a.value<b.value?-1:1)
  if(negative.length)sections.push({key:'owner-negative',title:'Отрицательный результат после расходов площадки',
    period:basis.period,action:'Сначала сверьте удержания и возвраты по SKU '+negative[0].row.sku+'.',
    note:'До себестоимости и налогов. Не списывайте эти суммы повторно.',
    lines:negative.map(({row,value})=>({label:'SKU '+row.sku,amount:money(value),refs:row.refs,
      detail:row.realizationLabel+': '+row.realization,role:'Подытог по товару'}))})
  if(rows.length<2||rows.some(r=>r.realizationLabel!==rows[0].realizationLabel))return sections
  const ranked=rows.map(row=>({row,value:skuMoneyCents(row.realization)!}))
    .sort((a,b)=>a.value===b.value?a.row.sku.localeCompare(b.row.sku):a.value>b.value?-1:1)
  if(ranked.some(t=>t.value<zero)||ranked[0].value===zero)return sections
  const total=ranked.reduce((n,t)=>n+t.value,zero)
  const leader=ranked[0].row
  sections.push({key:'owner-share',title:'Зависимость от ведущих товаров',period:basis.period,
    action:'Проверьте доступность SKU '+leader.sku+' и сроки пополнения. '+skuBasisAction(leader),
    note:leader.realizationLabel+'. Доли только среди представленных SKU. Группы пересекаются.',
    lines:[1,3,5].filter(n=>n<ranked.length).map(n=>{
      const top=ranked.slice(0,n)
      const value=top.reduce((s,t)=>s+t.value,zero)
      return {label:'Топ-'+n+': '+top.map(t=>t.row.sku).join(', '),amount:percent(value,total).replace(/^\+/,''),
        refs:Array.from(new Set(top.flatMap(t=>t.row.refs))),role:'Не прибавлять к реализации',
        detail:money(value)+' из '+money(total)+'. При снижении этой суммы на 10% разница составит '+money(value-round(value*BigInt(9),BigInt(10)))+'. Это не прогноз прибыли.'}
    })})
  return sections
}
