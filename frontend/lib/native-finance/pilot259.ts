import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { owner199 } from './owner199'
import { formatDriverMoney as rub } from './money'

type Step = Insight & { destination: number }

export function pilot259(g: Group85, sections: Insight[][], disk?: Pick<Storage,'getItem'>): Step[] {
  const { shop, current, before } = g
  const { id: store, market, periods } = shop
  const base = { store, group: 'С чего начать', amount: null }
  const [ready] = owner199(g, sections, disk)
  const period = periods[1]
  if (g.shop.partial && periods.includes(g.shop.partial.period))
    return [{ ...base, destination: 137, status: 'hold', title: 'Дополните выгрузку',
      detail: g.shop.partial.period + ' · Не все операции подтверждены.',
      action: 'Проверьте, каких строк не хватает, и загрузите полный XLSX за этот период.' }]

  if (ready.status === 'hold') {
    const step: Step = { ...ready, ...base, destination: 137 }
    const row = [...current, ...before.values()].find(r => r.sku === ready.sku && ready.detail.startsWith(r.period))
    if (!row) return [step]
    const source = ' Источник: ' + [...new Set(row.refs.filter(s => s.trim()))].join('; ')
    const detail = (why:string) => row.period + ' · ' + why + (row.refs.some(s=>s.trim()) ? source : '')
    if (!row.refs.some(s=>s.trim()))
      return [{ ...step, detail: detail('Не найдена исходная строка XLSX.'), action: 'Сверьте SKU с исходным файлом и загрузите его повторно.' }]
    if (!Number.isSafeInteger(row.net))
      return [{ ...step, detail: detail('Без итога начислений нельзя вычесть затраты.'),
        action: market==='ozon' ? 'Сверьте «Сумма итого, руб.» и SKU в начислениях за этот период.' : ready.action }]
    if (!Number.isSafeInteger(row.qty) || row.qty! <= 0)
      return [{ ...step, detail: detail('Без числа выкупленных штук нельзя определить затраты на продажи.'),
        action: market==='ozon' ? 'Сверьте «Количество» по SKU в строках продаж, не услуг.' : ready.action }]
    if (!Number.isSafeInteger(row.unit) || row.unit! <= 0 || row.extra == null || row.cogs == null) {
      const field = !row.unit || row.unit < 0 || row.cogs == null ? 'Себестоимость SKU' : 'Расходы вне XLSX'
      return [{ ...step, destination: 89, title: 'Заполните «' + field + '»',
        detail: detail('Начисления площадки не учитывают все ваши затраты.'),
        action: 'Выберите «Период цены»: ' + row.period + '. Укажите себестоимость и расходы вне XLSX за штуку. Нет доплат — укажите 0 только в расходах.' }]
    }
    return [step]
  }

  const tracked = (sections[50] ?? []).find(r => r.store === store && r.status === 'fact' &&
    r.detail.includes(period) && r.detail.includes(' Источник: ') && (!r.sku || before.has(r.sku)))
  if (tracked) return [{ ...base, sku: tracked.sku, destination: 139, status: 'check',
    title: 'Проверьте результат решения', detail: tracked.detail,
    action: 'Сверьте продажи и расходы до и после решения. Разница сама по себе не доказывает эффект.' }]

  const item = current.reduce((x,y) => x.profit! <= y.profit! ? x : y)
  return [{ ...base, sku:item.sku, destination:89, status:'fact', title:'Проверьте товар с наименьшим вкладом',
    detail:period+' · Вклад до налогов и постоянных расходов: '+rub(BigInt(item.profit!))+
      '. Источник: '+[...new Set(item.refs.filter(s=>s.trim()))].join('; '),
    action:item.profit! <= 0 ? 'До новой закупки сверьте цену продажи, удержания и себестоимость.' :
      'Сравните вклад с прошлым периодом и проверьте, какие расходы изменились.' }]
}
