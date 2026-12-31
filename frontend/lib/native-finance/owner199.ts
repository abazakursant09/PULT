import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { compute82 } from './profit82'
import { normalize } from './normalize237'
import { formatDriverMoney as rub } from './money'

export function owner199(g:Group85, sections:Insight[][], _disk?:Pick<Storage,'getItem'>):Insight[] {
  const { shop, current, before } = g
  const { id:store, market, periods } = shop
  const span = periods.join(' → ')
  const scope = { store, group:'С чего начать' }
  const hold = (title:string, action:string, row?:Group85['current'][number]):Insight[] => {
    const refs = [...new Set(row?.refs.map(s=>s.trim()).filter(Boolean))]
    return [{ ...scope, sku:row?.sku, status:'hold', amount:null, title, action,
      detail:(row?.period || span || 'Период не указан') + (refs.length?' Источник: '+refs.join('; '):'') }]
  }
  const files = market==='ozon' ? 'начисления с SKU, датой, суммой и количеством продаж' :
    market==='wildberries' ? 'сводку и детализацию за один период с совпадающим номером отчёта' :
    market==='yandex' ? 'платежи, заказы и услуги с номерами заказов и SKU' : 'начисления и продажи по SKU'
  if (!store.trim() || g.duplicate || new Set(current.map(r=>r.sku)).size!==current.length)
    return hold('Сверьте магазин и повторы', 'Оставьте одну версию данных каждого SKU за период.')
  if (!current.length || !before.size || periods.length!==2)
    return hold('Не хватает выгрузки', 'Загрузите XLSX за два периода: '+files+'.')
  try { normalize(periods,[]) } catch {
    return hold('Сверьте даты', 'Выберите два непересекающихся периода равной длины или два полных месяца.')
  }
  if (current.length!==before.size || current.some(r=>{
    const old=before.get(r.sku)
    return !r.sku.trim() || r.period!==periods[1] || !old || old.sku!==r.sku || old.period!==periods[0] ||
      old.pack!==r.pack || old.barcode!==r.barcode
  })) return hold('Состав SKU не совпадает', 'Сверьте периоды, коды товаров и упаковки в обеих выгрузках.')

  const rows = [...current,...before.values()]
  const missing = rows.find(r=>!Number.isSafeInteger(r.net) || !r.refs.some(s=>s.trim()))
  if (missing) return hold('Не сверены начисления', 'Проверьте XLSX: '+files+'.',missing)
  const qty = rows.find(r=>!Number.isSafeInteger(r.qty) || r.qty!<=0)
  if (qty) return hold('Нет подтверждённых продаж в штуках', market==='yandex'
    ? 'Подтвердите выкупленные штуки по SKU. Платёж и «Передано в доставку» не доказывают выкуп.'
    : market==='wildberries' ? 'Сверьте «Количество» в строках продажи детализации по коду номенклатуры.'
    : 'Проверьте количество в строках продажи по SKU, не в строках услуг.',qty)
  const cost = rows.find(r=>!Number.isSafeInteger(r.unit) || r.unit!<=0 || r.cogs==null || r.extra==null)
  if (cost) return hold('Укажите затраты по SKU',
    'Введите закупочную цену за штуку и дополнительные расходы за этот период. Если дополнительных расходов нет, укажите 0.',cost)
  for (const row of rows) {
    const checked=compute82(row)
    if (checked.profit===null || checked.profit!==row.profit || BigInt(row.unit!)*BigInt(row.qty!)!==BigInt(row.cogs!))
      return hold('Вклад не подтверждён',checked.reason || 'Пересчитайте себестоимость и вклад по SKU.',row)
  }

  const local = (index:number) => (sections[index] ?? []).filter(c=>c.store===store)
  const amount = current.reduce((s,r)=>s+BigInt(r.profit!),0n)
  const facts = local(0)
  if (facts.length) {
    const bySku = new Map(facts.map(c=>[c.sku,c]))
    if (facts.length!==current.length || current.some(r=>{
      const card=bySku.get(r.sku)
      return card?.status!=='fact' || card.amount!==BigInt(r.profit!)
    })) return hold('Расхождение по SKU','Сверьте повторные строки и суммы в разделе «Вклад по SKU».')
  }
  const summary = local(5).filter(c=>!c.sku)
  if (summary.length>1 || summary.some(c=>c.status!=='fact' || c.amount!==amount))
    return hold('Итог не сходится', 'Сверьте состав и вклад товаров с итогом магазина.')
  const ids = new Set(current.map(r=>r.sku))
  const next = local(41).find(c=>c.sku && ids.has(c.sku) && c.action.trim() && c.status!=='hold')
  const refs = [...new Set(current.flatMap(r=>r.refs).filter(s=>s.trim()))]
  return [{...scope,status:'fact',title:'Можно разбирать вклад товаров',amount,
    detail:span+' · SKU: '+current.length+'. Вклад за последний период: '+rub(amount)+
      '. Это не чистая прибыль. Источник: '+refs.join('; '),
    action:next ? 'Откройте очередь действий: SKU '+next.sku+' · '+next.title+'.' :
      'Откройте «Вклад по SKU» и проверьте товары с наименьшим вкладом.'}]
}
