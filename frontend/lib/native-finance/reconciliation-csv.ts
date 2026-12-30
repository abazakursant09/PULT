import {ownerReview} from './owner-review'
import {supplySections} from './owner-plan'
import {adReviewView} from './ad-review'
import {logisticsGrowthView} from './logistics-growth'
import {promoFundingView} from './promo-funding'
import {nextPromoDecision} from './sku-promo-next'
import {reconcilePromoFollowup} from './sku-promo-followup'
import {auditPromoAllocation,choosePromoAllocation} from './sku-promo-allocation'
import {financePreviewPriority} from './priority'
import {priorityStatusText} from './reconciliation-status'
import {skuBasisAction, skuBasisRows, skuVerifiedLogistics} from './sku-basis'
import {skuLogisticsLines, skuLogisticsTitle} from './sku-logistics'
import {returnTrendLines, returnTrendTitle} from './return-trend'
import {reasonLines,returnReasonsTitle,returnImpactTitle,type ReturnImpact} from './return-reason-impact'
import {measureView,type ReturnMeasure} from './return-measure'
import {decisionView,type ReturnDecision} from './return-decision'
import {watchView,type ReturnWatch} from './return-watch'
import {reviewView,type ReturnReview} from './return-review'
import {recoveryView,type ReturnRecovery} from './return-recovery'
import {historicReturnSource, refundAmount, returnBasisRows, returnCharges, returnFirstAction} from './return-basis'
import type {NativeFinancePreview} from './types'
import type {UploadComparison} from './upload-comparison'

const TOTAL = 'Итог из отчёта'
const PART = 'Часть итога — не прибавлять к итогу'
const GAP = 'Не объяснено деталями — не отдельный расход'

type PreviewLine = {label:string; amount:string; refs:string[]; detail:string; seller?:string|null; market?:string|null;
  before?:string; after?:string; delta?:string; role?:string; action?:string}
type PreviewSection = {key:string; title:string; note?:string; period?:string|null; action?:string|null; lines:PreviewLine[]}

function currentSections(result: NativeFinancePreview): PreviewSection[] {
  const delivery = logisticsGrowthView(result.logisticsGrowth)
  const ads = adReviewView(result.adReview)
  const promo = promoFundingView(result.promoFunding)
  return [
    {key:'logistics', title:'Почему изменилась логистика', note:delivery?.note, period:delivery?.period,
      action:delivery?.action ?? delivery?.emptyAction,
      lines:[...(delivery?.total ? [delivery.total] : []), ...(delivery?.rows ?? [])].map<PreviewLine>(row=>({
        label:row.label, amount:`${row.before} → ${row.after} (${row.delta})`, refs:row.refs,
        role: row===delivery?.total ? TOTAL : delivery?.total ? PART : undefined,
        before:row.before, after:row.after, delta:row.delta,
        detail:[row.note,row.detail ? `Число операций: ${row.detail.volume}; средний расход: ${row.detail.average}. Это не тариф.` : ''].filter(Boolean).join(' '),
      })).concat(delivery?.residual ? [{label:'Изменение вне подтверждённых статей',amount:delivery.residual,refs:[],detail:'',role:GAP}] : [])},
    {key:'ads', title:'Куда ушёл рекламный бюджет', note:ads?.note, period:ads?.period,
      action:ads?.first?.action ?? ads?.emptyAction,
      lines:(ads?.rows ?? []).map<PreviewLine>(row=>({
        label:row.sku ? `${row.label} · SKU ${row.sku}` : row.label, amount:row.spent, refs:row.refs,
        before:row.deltaText ? row.previous ?? undefined : undefined, after:row.spent, delta:row.deltaText ?? undefined,
        detail:[row.previous && row.deltaText ? `Было ${row.previous}; изменение ${row.deltaText}.` : '',
          row.retainedCount === null ? 'Связанные выкупы не подтверждены.' : `Выкупы после возвратов: ${row.retainedCount}; отсечение ${row.cutoff}.`,
          row.note].filter(Boolean).join(' '),
      }))},
    {key:'promo', title:'Кто оплатил скидку', note:promo?.note, period:promo?.period,
      action:promo?.rows[0]?.action ?? promo?.action,
      lines:(promo?.rows ?? []).map<PreviewLine>(row=>({label:row.label,amount:'',refs:row.refs,seller:row.seller,market:row.market,
        detail:`За счёт продавца: ${row.seller ?? 'не подтверждено'}. За счёт площадки: ${row.market ?? 'не подтверждено'}.`,
      })).concat((promo?.notices ?? []).map(row=>({label:row.label,amount:'',refs:row.refs,detail:row.action})))
        .concat((promo?.compensationSubtotals ?? []).map(row=>({
          label:`Итого по компенсациям ЯМ · ${row.period}`,amount:row.amount,refs:row.refs,
          role:'Подытог — не прибавлять к операциям',
          detail:'Начисления за вычетом возвратов компенсаций. Не общее сальдо отчёта.',
        })))},
  ]
}

export function previewSections(result: NativeFinancePreview, effect?:ReturnImpact, measure?:ReturnMeasure, decision?:ReturnDecision, watch?:ReturnWatch, review?:ReturnReview, recovery?:ReturnRecovery): PreviewSection[] {
  const sections:PreviewSection[]=[...ownerReview(result),...(result.pilotSections??[]),...supplySections(result),...currentSections(result)]
  if(result.intake&&result.comparison?.breakdown){
    const {weeks,groups}=result.comparison.breakdown
    const priority = (rows:typeof weeks, check:string, missing:string) => {
      if (!rows.length) return missing
      const ranked = rows.map(row=>{
        const value = row.delta.replace(/[\s₽]/g,'').replace('−','-')
        return {row, cents:/^[+-]?\d+[,.]\d{2}$/.test(value) ? BigInt(value.replace(/[,.]/,'')) : null}
      })
      if (ranked.some(x=>x.cents===null)) return 'Сверьте суммы в строках XLSX за оба периода.'
      const worst = ranked.reduce((a,b)=>a.cents! <= b.cents! ? a:b)
      const first = worst.cents! < 0n ? worst : ranked.reduce((a,b)=>a.cents! >= b.cents! ? a:b)
      return first.cents===0n ? 'Изменений нет. Сверьте полноту отчётов за оба периода.' :
        first.row.label+' ('+first.row.delta+'). '+check
    }
    const period=result.comparison.dates.join(' → ')
    sections.unshift({key:'weeks',title:'Начисления за полные недели',period,lines:weeks,
      note:weeks.length?'Изменение за равные отрезки по 7 дней с начала каждого периода. Неполная неделя исключена. Ноль означает отсутствие суммы в отчёте.':'Нет двух сопоставимых отрезков по 7 дней.',
      action:priority(weeks,'Сверьте выручку и списания за эти семь дней.','Добавьте отчёты минимум за семь дней в каждом периоде.')},
      {key:'families',title:'Изменение начислений по группам',period,lines:groups,
       note:'Все сопоставимые дни. Не прибавляйте к неделям. Группа берётся из явной категории товара. В основаниях — примеры строк.',
       action:priority(groups,'Проверьте состав SKU и возвраты.','Проверьте наличие группы товара в XLSX.')})
  }
  const allocation=result.skuPromoAllocation
  if(allocation){
    const plan=choosePromoAllocation(allocation,result.skuPromoFollowup??[])
    const section:PreviewSection={key:'promo-allocation',title:'Общий план акций и поставок',
      period:`${allocation.from}/${allocation.end}`,lines:[],
      note:'Один общий запас и бюджет. Суммы — сценарный результат после всех предусмотренных расходов; это не подтверждённая прибыль.',
      action:plan.status==='hold'?plan.reason:plan.action}
    if(plan.status==='hold') section.lines.push({label:'Пока не решать',amount:'',detail:plan.reason,refs:[]})
    else {
      if(!plan.current) section.lines.push({label:'Текущий план не подтверждён',amount:'',refs:[],
        detail:'Сравнение в рублях с текущим планом не показываем.'})
      for(const scenario of [plan.current,plan.best,plan.cautious].filter(p=>p!==null)){
        section.lines.push({label:scenario.name,amount:scenario.base,delta:scenario.delta??undefined,
          refs:scenario.refs,role:'Условный результат, не начисление',
          detail:`Осторожный результат: ${scenario.low}. Бюджет: ${scenario.budget}, свободно ${scenario.remaining}. Общая плата один раз: ${scenario.shared}.`+
            (scenario.name!=='Текущий план'&&scenario.delta?` К текущему плану: ${scenario.delta}.`:'')})
        for(const row of scenario.routes) section.lines.push({label:`${scenario.name} · ${row.market} · SKU ${row.sku}`,
          amount:row.base,refs:row.refs,role:'Вклад маршрута до общей платы',
          detail:`Партия ${row.units} шт., цена ${row.price}, общий пул ${row.pool}. Осторожный вклад: ${row.low}.`})
        for(const reserve of scenario.reserves) section.lines.push({label:`${scenario.name} · резерв ${reserve.id}`,
          amount:'',refs:scenario.refs,detail:`Осталось свободных: ${reserve.free} шт. Защищённый резерв: ${reserve.protected} шт.`})
      }
      for(const held of plan.routeHolds) section.lines.push({label:`${held.id} · не включён в сравнение`,amount:'',refs:[],detail:held.reason})
      if(result.skuPromoAllocationActual){
        const fact=auditPromoAllocation(allocation,plan,result.skuPromoAllocationActual)
        section.lines.push(fact.status==='hold'?{label:'Факт общего плана не подтверждён',amount:'',refs:[],detail:fact.reason}:
          {label:'Факт общего плана минус цель',amount:fact.delta,before:fact.target,after:fact.actual,delta:fact.delta,refs:fact.refs,
            detail:`Цель: ${fact.target}. Факт: ${fact.actual}. Потрачено: ${fact.spend}.`,
            role:'Итог связанного комплекта партий, не причинная оценка',action:fact.action})
        if(fact.status==='verified') for(const line of fact.contributions) section.lines.push({
          label:`Вклад в отличие факта · ${line.label}`,amount:line.amount,refs:line.refs,detail:'',
          role:'Часть разницы — не отдельный расход',
        })
      }
    }
    sections.push(section)
  }
  for(const item of result.skuPromoFollowup??[]){
    const r=reconcilePromoFollowup(item)
    const title={hold:'Пока не решать',excluded:'Исключение подтвердилось',confirmed:'Решение выполнилось, результат не ниже цели',
      'below-target':'Покрыло расходы, но ниже цели','not-covered':'Не покрыло расходы'}[r.status]
    let rows:PreviewLine[]
    const outcomeLabel=`SKU ${item.frozen.sku} · ${title}`
    if(r.status==='hold') rows=[{label:outcomeLabel,amount:'',refs:[],detail:r.action,role:'Эффект не подтверждён'}]
    else if(r.status==='excluded') rows=[{label:outcomeLabel,amount:r.charge,refs:r.refs,detail:
      'Подтверждённые начисления по акции: 0 ₽. Экономия против неучастия не рассчитана.',role:'Факт отсутствия списаний'}]
    else rows=[
      {label:outcomeLabel,amount:r.delta,before:r.target,after:r.fact,delta:r.delta,refs:r.refs,
        detail:`Цель: ${r.target}. Факт: ${r.fact}. Цена: ${r.price}. Выкупы после возвратов: ${r.plannedUnits} → ${r.retained}; порог: ${r.threshold}.`,
        role:'Факт минус зафиксированный сценарий — не причинный эффект'},
    ]
    sections.push({key:JSON.stringify(['sku-promo-followup',item.frozen.campaign,item.frozen.sku,item.frozen.period]),
      title:'Подтвердилось ли решение по акции',period:item.frozen.period,action:r.action,lines:rows,
      note:`Акция ${item.frozen.campaign} · SKU ${item.frozen.sku}. Сравнение с зафиксированным решением, после расходов и себестоимости.`})
  }
  for(const item of result.skuPromoPlanFact??[]){
    const confirmed=item.status==='verified'
    sections.push({key:JSON.stringify(['sku-promo-plan-fact',item.campaign,item.sku,item.period]),title:'План и факт акции по SKU',
      period:item.period,action:item.action,
      note:`Акция ${item.campaign} · SKU ${item.sku}. Результат до себестоимости продавца. Это разложение разницы, а не доказательство эффекта акции на спрос.`,
      lines:[
        {label:`Акция ${item.campaign} · SKU ${item.sku} · Факт минус план`, amount:confirmed?item.delta??'':'',
          ...(confirmed?{before:item.plan,after:item.fact,delta:item.delta}:{}),refs:confirmed?item.refs??[]:[],
          role:confirmed?'Итог — не прибавлять к вкладам':'Факт не подтверждён',action:item.action,
          detail:confirmed?`План: ${item.plan}. Факт: ${item.fact}. Выкупы до возвратов: ${item.soldPlan} → ${item.soldFact}; возвратов в факте: ${item.returnedFact}. Учтено по ${item.cutoff}.`:
            'Без подтверждённой связки с акцией факт и вклады в рублях не считаются.'},
        ...(confirmed?item.rows.map<PreviewLine>(row=>({
          label:row.label, amount:row.amount, delta:row.amount, refs:row.refs,
          role:'Часть разницы — не отдельное начисление',detail:'',
        })):[]),
      ]})
    if(result.skuPromoTerms!==undefined){
      const terms=result.skuPromoTerms.filter(t=>t.sku===item.sku&&t.campaign===item.campaign&&t.period===item.period)
      const decision=nextPromoDecision(item,terms.length===1?terms[0]:undefined)
      const label={repeat:'Повторить',reprice:'Изменить цену',exclude:'Исключить из этой акции',hold:'Пока не решать'}[decision.kind]
      const evidence='refs' in decision?decision.refs:[]
      const lines:PreviewLine[]=[{label:`SKU ${item.sku} · ${label}`,amount:'',detail:decision.reason,refs:evidence,role:'Сценарий, не прогноз спроса'}]
      if('currentPrice' in decision){
        const {pastNet,currentPrice,capPrice,currentResult,priceFloor,threshold,capThreshold,retained,stock}=decision
        lines.push(
          {label:'Прошлая акция после подтверждённой себестоимости',amount:pastNet,detail:'Подтверждённый результат связанного SKU.',refs:evidence},
          {label:'Цена безубыточности',amount:priceFloor??'',detail:priceFloor?`При ${retained} выкупах после возвратов, с учётом разовых расходов.`:
            'Нет положительного подтверждённого объёма.',refs:evidence},
          {label:'Порог выкупов при текущей цене',amount:threshold??'',detail:`Цена ${currentPrice}. ${threshold?'После возвратов.':'Недостижим при этой цене.'}`,refs:evidence},
          {label:'Результат при текущей цене',amount:currentResult,detail:`Консервативный объём: ${retained}; доступный запас: ${stock}.`,refs:evidence},
          {label:'Порог при максимально допустимой цене',amount:capThreshold??'',detail:`Цена ${capPrice}. ${capThreshold?'Сопоставьте с доступным запасом.':'Недостижим при этой цене.'}`,refs:evidence},
        )
        if(decision.kind==='reprice') lines.push(
          {label:'Проверенный вариант новой цены',amount:decision.alternative.price,detail:
            `Порог выкупов: ${decision.alternative.threshold}; подтверждённый консервативный объём: ${decision.alternative.retained}.`,refs:evidence},
          {label:'Результат при новой цене',amount:decision.alternative.result,detail:'Условный результат на указанном объёме.',refs:evidence},
        )
      }
      sections.push({key:JSON.stringify(['sku-promo-next',item.campaign,item.sku,item.period]),title:'Что делать с SKU в следующей акции',
        period:terms.length===1?`${terms[0].nextStart}/${terms[0].nextEnd}`:item.period,
        note:`Акция ${item.campaign} · SKU ${item.sku}. Расчёт на подтверждённых сценарных условиях, без автоматического изменения цены.`,
        lines})
    }
  }
  for(const item of result.skuDiscountEffect??[]){
    sections.push({key:JSON.stringify(['sku-discount',item.sku,item.period]),title:'Скидка и результат по SKU',
      period:item.period,action:item.action,
      note:'Только денежные доли на тех же позициях после связанных сторно. Сравнение при неизменных прочих расходах; это не эффект на спрос и не чистая прибыль.',
      lines:[
        ...(['seller','market','fee'] as const).map<PreviewLine>(key=>{
          const part=item.parts.find(p=>p.key===key)
          const title={seller:'Доля продавца',market:'Денежная доля площадки',fee:'Плата за участие'}[key]
          return {label:`SKU ${item.sku} · ${title}`,amount:part?.net??'',refs:part?.refs??[],
            detail:part?`Начислено: ${part.accrued}. Связанные сторно: ${part.reversed}. Нетто уже включает сторно.`:'Сумма не подтверждена.',
            role:part?'Состав расчёта — не прибавлять к подытогу':'Неизвестно, не ноль'}
        }),
        {label:`SKU ${item.sku} · Изменение результата из-за скидки и платы`,amount:item.status==='verified'?item.impact??'':'',
          ...(item.status==='verified'?{before:item.before,after:item.after,delta:item.impact}:{}),
          refs:item.refs,action:item.action,
          role:item.status==='verified'?'Сравнение — не отдельный расход':'Результат не подтверждён',
          detail:item.status==='verified'?`Скидка покупателю: ${item.discount}. При той же реализации по количеству и тех же прочих расходах: ${item.before} → ${item.after}. Компенсация уже учтена.`:
            'Недостаточно доказательств, чтобы посчитать вклад скидки в рублях.'},
      ]})
  }
  if(result.campaignContribution?.length) sections.push({key:'campaign-contribution',title:'Сверка рекламных кампаний',
    note:'Подтверждённые расходы и выкупы; частная себестоимость и итог окупаемости в CSV не выгружаются.',
    lines:result.campaignContribution.flatMap(row=>[
      {label:`Кампания ${row.id} · расход`,amount:row.spend,refs:row.refs,
        detail:`${row.period}. ${row.status==='verified'?'Связь с выкупами подтверждена.':'Окупаемость не рассчитана.'}`,
        action:row.action,role:'Не прибавлять к уже учтённым расходам'},
      ...row.skus.map(item=>({label:`Кампания ${row.id} · SKU ${item.sku} после расходов`,amount:item.afterAds,
        refs:item.refs,detail:`${item.retained} выкупов после возвратов до ${row.cutoff}; реклама уже вычтена.`,
        role:'Подытог до себестоимости; не прибавлять к сумме кампании'})),
    ])})
  const skuChange=result.skuLogisticsChange
  if(skuChange) sections.splice(1,0,{key:'sku-logistics-change',title:'Что изменило логистику по SKU',
    period:skuChange.period,note:skuChange.note,lines:skuChange.lines.map(row=>({
      label:`SKU ${row.sku} · ${row.direction==='forward'?'прямая':'обратная'} доставка`,
      amount:row.delta,before:row.before,after:row.after,delta:row.delta,refs:row.refs,
      detail:`Из-за числа операций: ${row.volume} (${row.countBefore} → ${row.countAfter}). Из-за средней стоимости: ${row.unitCost} (${row.averageBefore} → ${row.averageAfter} за операцию).`,
      action:'Сначала сверьте число связанных операций и начисления по строкам двух периодов.',
      role:'Два вклада составляют изменение; не суммировать повторно',
    }))})
  if(result.returnTrend){
    const trend=result.returnTrend, lines=returnTrendLines(trend)
    sections.splice(1,0,{key:'return-trend',title:returnTrendTitle,period:trend.period,lines,
      action:lines[0]?.action??trend.action,note:trend.note})
    if(trend.historical) sections.push({key:'historical-return-trend',title:`Подтверждённая история Ozon · ${returnTrendTitle}`,
      period:trend.historical.period,note:trend.historical.note,
      lines:returnTrendLines(trend.historical).map(line=>({...line,action:undefined}))})
  }
  const sku=result.skuLogistics
  const reasons=result.returnTrend?.reasons
  if(measure){
    const view=measureView(measure)
    sections.splice(2,0,{key:'return-measure',title:view.title,note:view.note,lines:view.rows,action:view.action})
  }
  if(decision){
    const view=decisionView(decision)
    sections.splice(1,0,{key:'return-decision',title:view.title,note:view.note,lines:view.rows,action:view.action})
  }
  if(watch){
    const view=watchView(watch)
    sections.splice(1,0,{key:'return-watch',title:view.title,note:view.note,lines:view.rows,action:view.action})
  }
  if(review){
    const view=reviewView(review)
    sections.splice(1,0,{key:'return-review',title:view.title,note:view.note,lines:view.rows,action:view.action})
  }
  if(recovery){
    const view=recoveryView(recovery)
    sections.splice(1,0,{key:'return-recovery',title:view.title,note:view.note,lines:view.rows,action:view.action})
  }
  if(reasons){
    const lines=reasonLines(reasons)
    sections.splice(2,0,{key:'return-reasons',title:returnReasonsTitle,period:result.returnTrend?.period,
      note:reasons.note,lines,action:lines[0]?.action})
    if(effect) sections.splice(3,0,{key:'return-impact',title:returnImpactTitle,period:result.returnTrend?.period,
      lines:[{label:effect.label,amount:effect.delta??'',before:effect.before,after:effect.after,delta:effect.delta,
        refs:effect.refs,role:effect.status,detail:(effect.before&&effect.after?`${effect.before} → ${effect.after}. `:'')+effect.detail}]})
  }
  if(sku&&(sku.rows.length||sku.unmatched||sku.historical)){
    const lines=skuLogisticsLines(sku)
    sections.splice(1,0,{key:'sku-logistics',title:skuLogisticsTitle,period:sku.period,lines,
      action:lines[0]?.action??sku.action,
      note:sku.note+(sku.unmatched?` Не распределены строки логистики: ${sku.unmatched}.`:'')})
  }
  if(sku?.historical){
    const history=sku.historical
    sections.push({key:'historical-sku-logistics',title:`Подтверждённая история Ozon · ${skuLogisticsTitle}`,
      period:history.period, note:history.note,lines:skuLogisticsLines(history).map(line=>({...line,action:undefined}))})
  }
  const logisticsGrowth=result.logisticsGrowth?.historical,adReview=result.adReview?.historical
  if(logisticsGrowth||adReview) sections.push(...currentSections({logisticsGrowth,adReview})
    .filter(section=>section.lines.length>0)
    .map(section=>({...section,key:`historical-${section.key}`,title:`Подтверждённая история Ozon · ${section.title}`,
      note:`Другой период. Не итог спорного месяца. ${section.note??''}`,
      lines:section.lines.map(line=>({...line,role:`Другой период — не прибавлять к текущему итогу${line.role?` · ${line.role}`:''}`}))})))
  return sections
}

function quote(value: string) {
  const isFormula = /^[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+\-@＝＋－＠]/.test(value)
    || /^[\t\r\n]/.test(value)
  return '"' + ((isFormula ? "'" : '') + value).replace(/"/g, '""') + '"'
}

export function financePreviewCsv(result: NativeFinancePreview, comparison?:UploadComparison, effect?:ReturnImpact, measure?:ReturnMeasure, decision?:ReturnDecision, watch?:ReturnWatch, review?:ReturnReview, recovery?:ReturnRecovery) {
  const table = [['Раздел','Период','Показатель','Сумма','За счёт продавца','За счёт площадки',
    'Было','Стало','Изменение','Пояснение','Строки XLSX','Что проверить первым','Что сверить в следующем отчёте','Роль строки','Статус проверки']]
  const first = financePreviewPriority(result)
  if (first) table.push(['Начните с этого',first.period ?? '',first.label,first.amount ?? '','','','','','',
    first.confirmed ? 'Это наблюдение, не расчёт убытка.' : 'Сумма не подтверждена.',
    first.refs.join('\n'),first.action,first.measure,'Рекомендация — не отдельный расход',priorityStatusText[first.status]])
  if(comparison) table.push(['После новой загрузки',comparison.period,comparison.label,'','','',
    comparison.before??'',comparison.after??'',comparison.delta??'',
    [comparison.explanation,comparison.perOperation].filter(Boolean).join(' '),comparison.refs.join('\n'),
    '','','Сравнение — не отдельный расход',comparison.status])
  for (const section of previewSections(result,effect,measure,decision,watch,review,recovery)) {
    table.push([section.title,section.period ?? '', 'Основание', '', '', '', '', '', '', section.note ?? '', '', section.action ?? '', '', '', ''])
    for (const row of section.lines) table.push([section.title,section.period ?? '',row.label,
      row.amount,row.seller ?? '',row.market ?? '',row.before ?? '',row.after ?? '',row.delta ?? '',row.detail,row.refs.join('\n'),row.action??'','',row.role ?? '', ''])
  }
  if(result.intake && result.comparison){
    const c=result.comparison
    for(const [label,before,after,delta,rate] of c.totals){
      table.push(['Сопоставимые дни Ozon',c.dates.join(' → '),label,'','','',before,after,delta,
        rate,'','','','Сравнение — не суммировать с начислениями',''])
    }
  }
  table.push(...sourceRows(result))
  return '\uFEFF' + table.map(fields=>fields.map(quote).join(';')).join('\r\n') + '\r\n'
}
export function sourceRows(result:NativeFinancePreview) {
  const table:string[][]=[]
  if(result.skuBasis){
    const basis=result.skuBasis
    if(basis.note) table.push(['Результат по товарам',basis.period??'','Основание','','','','','','',basis.note,'','','','',''])
    for(const row of skuBasisRows(basis)){
      const covered=Boolean(row.platformResult&&!row.missing.length)
      table.push(['Результат по товарам',basis.period??'',`SKU ${row.sku} · ${row.realizationLabel}`,row.realization,
        '','','','','',row.missing.join(' '),row.refs.join('\n'),skuBasisAction(row),'','Подтверждённая сумма источника',
        covered?'Расходы площадки подтверждены':'Результат после расходов площадки не подтверждён'])
      if(covered) table.push(['Результат по товарам',basis.period??'',`SKU ${row.sku} · После расходов площадки`,row.platformResult!,
        '','','','','','До себестоимости продавца',row.expenseAudit?.refs.join('\n')??'','','','Подытог — не прибавлять к реализации',''])
      if(covered&&row.expenseAudit?.status==='verified') for(const line of row.expenseAudit.lines){
        table.push(['Результат по товарам',basis.period??'',`SKU ${row.sku} · ${line.label}`,line.amount,
          '','','','','',line.counted?'Сверено до копейки':'Уже учтено в реализации; повторно не вычитать',
          line.refs.join('\n'),'','','Расход — состав подытога',''])
      }
      const logistics=skuVerifiedLogistics(basis.period,row,result.skuLogistics)
      if(logistics) table.push(['Результат по товарам',basis.period??'',`SKU ${row.sku} · После подтверждённой логистики`,logistics.after,
        '','','','',logistics.drag,`Прямая: ${logistics.forward}. Обратная: ${logistics.reverse}. До других расходов и себестоимости.`,
        logistics.refs.join('\n'),logistics.action,'','Подытог — не прибавлять к реализации или к разделу логистики',''])
    }
  }
  if(result.returnBasis){
    const basis=result.returnBasis
    table.push(['Возвраты по товарам','','Основание','','','','','','',basis.note,'','','','',''])
    for(const row of returnBasisRows(basis)){
      const amount=refundAmount(row), sale=historicReturnSource(row)
      table.push(['Возвраты по товарам',row.period,`SKU ${row.sku} · ${amount?row.amountLabel:'Возврат'}`,amount??'',
        '','','','','',sale?`Исходная продажа: ${sale.day}. Возвращено SKU: ${sale.units}.`:'',
        row.refs.join('\n'),returnFirstAction(row),'','Денежная операция — не убыток',amount?'Сумма источника':'Сумма не подтверждена'])
      for(const charge of returnCharges(row)) table.push(['Возвраты по товарам',row.period,`SKU ${row.sku} · ${charge.label}`,charge.amount,
        '','','','','','',charge.refs.join('\n'),'','','Удержание или сторно — отдельно от возврата','Сумма источника'])
    }
  }
  return table
}
