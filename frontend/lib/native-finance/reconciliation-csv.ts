import {adReviewView} from './ad-review'
import {ownerReview} from './owner-review'
import {supplySections} from './owner-plan'
import {logisticsGrowthView} from './logistics-growth'
import {promoFundingView} from './promo-funding'
import {financePreviewPriority} from './priority'
import {priorityStatusText} from './reconciliation-status'
import {skuBasisAction, skuBasisRows} from './sku-basis'
import {historicReturnSource, refundAmount, returnBasisRows, returnCharges, returnFirstAction} from './return-basis'
import type {NativeFinancePreview} from './types'

const TOTAL = 'Итог из отчёта'
const PART = 'Часть итога — не прибавлять к итогу'
const GAP = 'Не объяснено деталями — не отдельный расход'

type PreviewLine = {label:string; amount:string; refs:string[]; detail:string; seller?:string|null; market?:string|null;
  before?:string; after?:string; delta?:string; role?:string}
type PreviewSection = {key:string; title:string; note?:string; period?:string|null; action?:string|null; lines:PreviewLine[]}

export function previewSections(result: NativeFinancePreview): PreviewSection[] {
  const delivery = logisticsGrowthView(result.logisticsGrowth)
  const ads = adReviewView(result.adReview)
  const promo = promoFundingView(result.promoFunding)
  return [
    ...ownerReview(result),
    ...supplySections(result),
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

function quote(value: string) {
  const isFormula = /^[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+\-@＝＋－＠]/.test(value)
    || /^[\t\r\n]/.test(value)
  return '"' + ((isFormula ? "'" : '') + value).replace(/"/g, '""') + '"'
}

export function financePreviewCsv(result: NativeFinancePreview) {
  const table = [['Раздел','Период','Показатель','Сумма','За счёт продавца','За счёт площадки',
    'Было','Стало','Изменение','Пояснение','Строки XLSX','Что проверить первым','Что сверить в следующем отчёте','Роль строки','Статус проверки']]
  const first = financePreviewPriority(result)
  if (first) table.push(['Начните с этого',first.period ?? '',first.label,first.amount ?? '','','','','','',
    first.confirmed ? 'Это наблюдение, не расчёт убытка.' : 'Сумма не подтверждена.',
    first.refs.join('\n'),first.action,first.measure,'Рекомендация — не отдельный расход',priorityStatusText[first.status]])
  for (const section of previewSections(result)) {
    table.push([section.title,section.period ?? '', 'Основание', '', '', '', '', '', '', section.note ?? '', '', section.action ?? '', '', '', ''])
    for (const row of section.lines) table.push([section.title,section.period ?? '',row.label,
      row.amount,row.seller ?? '',row.market ?? '',row.before ?? '',row.after ?? '',row.delta ?? '',row.detail,row.refs.join('\n'),'','',row.role ?? '', ''])
  }
  if(result.skuBasis){
    const basis=result.skuBasis
    if(basis.note) table.push(['Результат по товарам',basis.period??'','Основание','','','','','','',basis.note,'','','','',''])
    for(const row of skuBasisRows(basis)){
      const covered=Boolean(row.platformResult&&!row.missing.length)
      table.push(['Результат по товарам',basis.period??'',`SKU ${row.sku} · ${row.realizationLabel}`,row.realization,
        '','','','','',row.missing.join(' '),row.refs.join('\n'),skuBasisAction(row),'','Подтверждённая сумма источника',
        covered?'Расходы площадки подтверждены':'Результат после расходов площадки не подтверждён'])
      if(covered) table.push(['Результат по товарам',basis.period??'',`SKU ${row.sku} · После расходов площадки`,row.platformResult!,
        '','','','','','До себестоимости продавца','','','','Подытог — не прибавлять к реализации',''])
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
  return '\uFEFF' + table.map(fields=>fields.map(quote).join(';')).join('\r\n') + '\r\n'
}
