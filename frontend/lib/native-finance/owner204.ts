import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { normalize } from './normalize237'
import { owner199 } from './owner199'
import { formatDriverMoney as rub } from './money'

const day = 86400000
const iso = (time:number) => new Date(time).toISOString().slice(0,10)
const month = (p:string) => p.slice(8,10)==='01' && iso(Date.parse(p.slice(-10))+day).endsWith('-01')

export function owner204(g:Group85, sections:Insight[][], disk?:Pick<Storage,'getItem'>):Insight[] {
  const { shop, current, before } = g
  const { id:store, periods, market } = shop
  const scope = { store, group:'Следующая выгрузка', amount:null }
  const refs = [...new Set([...before.values(),...current].flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
  const source = refs.length ? ' Источник: '+refs.join('; ') : ''
  const hold = (title:string, action:string):Insight[] => [{...scope,status:'hold',title,
    detail:(periods.join(' → ') || 'Даты не указаны')+source,action}]
  if (periods.length!==2 || periods.some(p=>!p))
    return hold('Не хватает периода','Загрузите два полных соседних периода одного магазина.')
  let span
  try { span=normalize(periods,[]) } catch {
    return hold('Даты не сопоставимы','Проверьте даты: нужны два полных месяца или два равных интервала без пересечения.')
  }
  const [prior,base]=periods
  const afterPrior=Date.parse(prior.slice(-10))+day
  if (afterPrior!==Date.parse(base.slice(0,10)))
    return hold('Пропуск между отчётами','Восстановите данные за '+iso(afterPrior)+' — '+iso(Date.parse(base.slice(0,10))-day)+'.')
  if (shop.partial && periods.includes(shop.partial.period))
    return hold('Неполная выгрузка','Замените неполные данные за '+shop.partial.period+' полным XLSX без фильтров.')
  const [ready]=owner199(g,sections,disk)
  if (ready.status==='hold') return [{...ready,group:scope.group,
    detail:ready.detail+(ready.detail.includes(' Источник: ')?'':source)}]

  const start=Date.parse(base.slice(-10))+day
  const end=new Date(start)
  if (month(prior) && month(base)) end.setUTCMonth(end.getUTCMonth()+1)
  else end.setUTCDate(end.getUTCDate()+span.afterDays)
  if (end.getUTCFullYear()>9999) return hold('Проверьте год','Уточните даты окончания отчётов.')
  const target=iso(start)+'/'+iso(end.getTime()-day)
  const fields = market==='wildberries' ? 'Номер отчёта, код номенклатуры, количество, реализация, удержания и доставка.' :
    market==='ozon' ? 'ID магазина и начисления, дата, SKU, тип начисления, сумма и количество продаж.' :
    market==='yandex' ? 'ID магазина, заказ, SKU, платежи и услуги. Отгрузка не подтверждает выкуп.' :
    'Магазин, SKU, даты, продажи и расходы.'
  const cards:Insight[]=[{...scope,status:'check',title:'Следующая сверка с '+iso(end.getTime()),
    detail:'Оставьте '+base+' и добавьте '+target+'. Это дата проверки после закрытия периода, не срок публикации.'+source,
    action:'Сохраните XLSX без фильтров. '+fields+' Не меняйте коды SKU и упаковку; подтвердите себестоимость.'}]
  const local=(sections[26]??[]).filter(r=>r.store===store && r.status==='model' &&
    r.sku && r.detail.startsWith(target) && typeof r.amount==='bigint')
  const forecast=local.find(r=>current.some(x=>x.sku===r.sku) && local.filter(x=>x.sku===r.sku).length===1)
  const goal=forecast ? ' Оценка по SKU '+forecast.sku+': '+rub(forecast.amount!)+'.' : ''
  cards.push({...scope,sku:forecast?.sku,status:forecast?'model':'check',title:'Что проверить после загрузки',
    detail:base+' → '+target+'. Сравните выкупы и вклад после затрат.'+goal+
      ' Изменение вклада не доказывает эффект решения.'+source,
    action:forecast?'Сохраните прогноз до загрузки. Затем сверьте факт минус прогноз по тому же SKU.':
      'Сверьте вклад одинаковых SKU и продажи в день. Сопоставимый прогноз не найден.'})
  return cards
}
