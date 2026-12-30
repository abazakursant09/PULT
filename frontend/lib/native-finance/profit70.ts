import type {Row70} from './input70'
import type {Insight} from './types250'
import {formatDriverMoney as rub} from './money'

function validPeriod(period:string) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}\/[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(period)) return false
  const [start,end] = period.split('/')
  return start <= end && [start,end].every(day =>
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day)
}

export function profit70(rows:Row70[], stores:string[], tax:bigint|null,
                         fixed:bigint|null, other:bigint|null):Insight[] {
  const selected = new Set(stores)
  const found = new Set<string>(), seen = new Set<string>(), gaps = new Set<string>()
  if (!stores.length || stores.some(id => !id.trim())) gaps.add('список магазинов')
  if (selected.size !== stores.length) gaps.add('повтор магазина')
  let period = '', total = 0n
  for (const row of rows) {
    if (!selected.has(row.store)) continue
    const {store,sku,net,missing} = row
    found.add(store)
    const key = JSON.stringify([store,sku])
    if (!sku.trim()) gaps.add('SKU в магазине ' + store)
    if (seen.has(key)) gaps.add('повтор SKU ' + sku + ' в магазине ' + store)
    seen.add(key)
    if (!validPeriod(row.period) || (period && period !== row.period))
      gaps.add('единый период для всех магазинов')
    period = row.period
    if (typeof net !== 'bigint' || missing.length)
      gaps.add(store + ' / ' + sku + ': ' + (missing.join(', ') || 'вклад после себестоимости'))
    else total += net
  }
  for (const store of selected) if (!found.has(store)) gaps.add('отчёт магазина ' + store)

  const group = 'Разбор'
  const hold = (title:string, detail:string, action:string):Insight =>
    ({group,title,status:'hold',amount:null,detail,action})
  const contribution:Insight = gaps.size
    ? hold('Вклад по товарам','Общий вклад не подтверждён.','Проверьте: ' + [...gaps].join('; ') + '.')
    : {group,title:'Вклад по товарам',status:'fact',amount:total,
       detail:period + ' · ' + rub(total) + ' после себестоимости, до общих расходов.',
       action:'Сверьте охват товаров и магазинов за период.'}

  const expenses = [['налоги',tax],['постоянные расходы',fixed],['иные расходы',other]] as const
  const absent = expenses.filter(([,v]) => typeof v !== 'bigint' || v < 0n).map(([name]) => name)
  const title = 'Прибыль собственника'
  if (gaps.size || absent.length || tax === null || fixed === null || other === null) {
    const action = [gaps.size ? 'Сверьте вклад по товарам.' : '',
      absent.length ? 'Укажите за период: ' + absent.join(', ') + '. Если расходов нет, введите 0.' : '']
    return [contribution,hold(title,'Прибыль не подтверждена.',action.filter(Boolean).join(' '))]
  }
  const amount = total - tax - fixed - other
  return [contribution,{group,title,status:'fact',amount,
    detail:period + ' · Вклад ' + rub(total) + ', налоги ' + rub(tax) + ', постоянные расходы ' +
      rub(fixed) + ', иные расходы ' + rub(other) + '. Итог: ' + rub(amount) + '.',
    action:'Проверьте, что общие расходы не учтены повторно в товарах.'}]
}
