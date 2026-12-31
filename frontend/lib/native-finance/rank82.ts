import { formatDriverMoney as rub } from './money'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'

function source(rows:Econ82[]) {
  const refs = [...new Set(rows.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

function turnover(row:Econ82) {
  return row.sales !== null && Number.isSafeInteger(row.sales) && row.sales > 0
}

export function rank82(rows:Econ82[], store:string):Insight[] {
  if (!rows.length) return []
  const period = rows.reduce((latest,r) => r.period > latest ? r.period : latest,'')
  const groups = new Map<string,Econ82[]>()
  for (const row of rows) {
    if (row.period !== period) continue
    const items = groups.get(row.sku) ?? []
    items.push(row)
    groups.set(row.sku,items)
  }
  const scope = {store,group:'Разбор'}
  const excluded:Insight[] = []
  const known:Econ82[] = []
  const losses:{row:Econ82; amount:bigint}[] = []
  for (const [sku,items] of groups) {
    const [row] = items
    if (items.length !== 1 || !sku.trim() || row.reason || !Number.isSafeInteger(row.profit)) {
      const reason = items.length !== 1 ? 'Повтор SKU за период.' : !sku.trim() ? 'Не указан SKU.' :
        row.reason || row.missing.join('; ') || 'Нет подтверждённого вклада.'
      excluded.push({...scope,sku,title:'Вне рейтинга · '+sku,status:'hold',amount:null,
        detail:period+' · '+reason+source(items),
        action:items.length !== 1 ? 'Сверьте повторные строки до расчёта.' :
          'Сверьте начисления, себестоимость и дополнительные затраты по товару.'})
      continue
    }
    known.push(row)
    if (row.profit! < 0) losses.push({row,amount:BigInt(row.profit!)})
  }
  losses.sort((a,b) => Number(turnover(b.row))-Number(turnover(a.row)) ||
    (a.amount === b.amount ? a.row.sku.localeCompare(b.row.sku,'ru') : a.amount < b.amount ? -1 : 1))
  const total = losses.reduce((sum,l) => sum+l.amount,0n)
  const summary:Insight = {...scope,title:'Потери по убыточным товарам',
    status:known.length ? 'fact' : 'hold',amount:known.length ? total : null,
    detail:period+' · Вклад известен для '+known.length+' из '+groups.size+' SKU. Исключено: '+excluded.length+
      '. Убыточных: '+losses.length+'. '+(known.length ?
        'Потери: '+rub(-total)+'. Положительный вклад других товаров не вычитали.' :
        'Сумма потерь неизвестна.')+source(known),
    action:losses.length ? 'Сначала проверьте товары с продажами и отрицательным вкладом. Не складывайте итог со строками.' :
      excluded.length ? 'Проверьте причины исключения товаров ниже.' : 'Повторите сверку за следующий период.'}
  const ranked = losses.map(({row,amount},i):Insight => {
    const sales = row.sales !== null && Number.isSafeInteger(row.sales) ? rub(BigInt(row.sales)) : 'нет данных'
    return {...scope,sku:row.sku,status:'fact',amount,
      title:'№'+(i+1)+' · '+(turnover(row) ? 'Продажи есть, вклад отрицательный' : 'Отрицательный вклад')+' · '+row.sku,
      detail:period+' · Валовые продажи: '+sales+'. Вклад: '+rub(amount)+'.'+source([row]),
      action:turnover(row) ? 'Сверьте цену продажи, удержания и себестоимость единицы.' :
        'Сверьте продажи, возвраты и начисления за период по исходным строкам.'}
  })
  return [summary,...ranked,...excluded]
}
