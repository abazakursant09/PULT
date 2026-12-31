import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision } from './money'

export function returns83(rows:Econ82[], store:string):Insight[] {
  const period = rows.reduce((latest,r) => r.period > latest ? r.period : latest,'')
  const groups = new Map<string,Econ82[]>()
  for (const row of rows) {
    if (row.period !== period) continue
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku,group)
  }
  return Array.from(groups, ([sku,items]):Insight => {
    const scope = {store,sku,group:'Разбор',title:'Если предотвратить один возврат',amount:null}
    const refs = [...new Set(items.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const hold = (action:string):Insight => ({...scope,status:'hold',
      detail:period+' · Эффект одного предотвращённого возврата не рассчитан.'+source,action})
    if (items.length !== 1) return hold('Сверьте повторные строки SKU за один период.')
    if (!store.trim() || !sku.trim() || !period.trim() || !refs.length)
      return hold('Подтвердите магазин, SKU, период и ссылку на строку отчёта о возвратах.')
    const {returnCount83:count,returnFees83:fees} = items[0]
    if (count == null || !Number.isSafeInteger(count) || count < 1 ||
        fees == null || !Number.isSafeInteger(fees) || fees < 0)
      return hold('Нужны хотя бы один подтверждённый возврат, точное число возвратов и сумма обратной логистики именно по ним.')

    const average = roundDriverDivision(BigInt(fees),BigInt(count))
    return {...scope,status:'model',
      detail:period+' · Обратная логистика: '+rub(BigInt(fees))+'. Возвратов: '+count+
        '. При одном возврате меньше и прежнем среднем тарифе расходы снизились бы на '+rub(average)+
        '. Это не прирост прибыли: возврат выручки и стоимость профилактики не учтены.'+source,
      action:'Сверьте причину возврата по акту и сравните стоимость меры со средней обратной доставкой. Не складывайте сценарии.'}
  })
}
