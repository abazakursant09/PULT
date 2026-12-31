import { formatDriverMoney as rub } from './money'
import type { Return75 } from './returns75'
import type { Insight } from './types250'

export function prevent75(rows:Return75[], store:string):Insight[] {
  if (!store.trim()) return []
  const cases = new Map<string,Return75 | null>()
  for (const row of rows) {
    if (!row.key.trim()) continue
    const prior = cases.get(row.key)
    if (prior === undefined) cases.set(row.key,row)
    else if (prior && (prior.sku !== row.sku || prior.period !== row.period ||
      prior.reverse !== row.reverse || prior.compensation !== row.compensation ||
      prior.refund !== row.refund || prior.reason !== row.reason)) cases.set(row.key,null)
  }

  const result:Insight[] = []
  for (const [key,row] of cases) {
    if (!row || !row.sku.trim() || !row.period.trim()) {
      result.push({store,status:'hold',amount:null,title:'Сверьте возврат ' + key,
        detail:'Неоднозначные данные возврата. Предел затрат не рассчитан.',
        action:'Сверьте товар, период и суммы по ключу возврата.'})
      continue
    }
    const {sku,period,reason,reverse,refs} = row
    const basis = period + ' · Причина по документу: ' + (reason?.trim() || 'не указана') + '. '
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    if (reverse === null || !Number.isSafeInteger(reverse) || reverse <= 0) {
      result.push({store,sku,status:'hold',amount:null,title:'Уточните обратную логистику',
        detail:basis + 'Нет подтверждённой положительной суммы обратной доставки.'+source,
        action:'Найдите начисление за этот возврат. Возврат денег покупателю не заменяет тариф.'})
      continue
    }
    const limit = BigInt(reverse)
    result.push({store,sku,status:'model',amount:limit,title:'Предел затрат на предотвращение одного возврата',
      detail:basis + 'Сценарий: если избежать одной такой обратной доставки, при затратах ' +
        rub(limit) + ' эффект по логистике нулевой. Для плюса — не более ' + rub(limit-1n) +
        ' на весь тест за один предотвращённый случай. Это не гарантированная экономия. ' +
        'Возврат денег и компенсацию не учитываем; проверьте, не возмещена ли доставка.'+source,
      action:(/^(повреждение|поврежд[её]н|разбит)/i.test(reason?.trim()||'')
        ? 'Сравните упаковку повреждённых и целых товаров одной партии. Проверьте усиление на малой партии. '
        : /размер/i.test(reason||'')?'Сравните фактические размеры товара с таблицей в карточке. '
        : /брак|дефект/i.test(reason||'')?'Сверьте акты и партию поставщика до повторной закупки. '
        : 'Проверьте причину в акте возврата до любых изменений. ') +
        'Цену проверьте в расчёте вклада. До изменения ассортимента или закупки сравните частоту возвратов с продажами.'})
  }
  return result
}
