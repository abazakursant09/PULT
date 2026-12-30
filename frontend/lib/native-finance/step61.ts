import { formatDriverMoney as rub } from './money'
import type { PulseShop } from './types'

const instructions = new Map([
  ['wildberries', {
    delivery: 'В детализации WB сверьте по Srid и RRD ID доставку покупателю, обратные рейсы и сторно.',
    ads: 'В WB сопоставьте списания за продвижение с отчётом по кампаниям и датами корректировок.',
  }],
  ['ozon', {
    delivery: 'В начислениях Ozon сверьте по номеру отправления прямую и обратную логистику и отмены начислений.',
    ads: 'В начислениях Ozon сверьте ID кампании и начисления с отчётом продвижения. Разделите оплату за клик и за заказ.',
  }],
  ['yandex', {
    delivery: 'В «Стоимости услуг» Яндекс Маркета сверьте доставку и возвраты по номеру заказа с отчётом «По заказам».',
    ads: 'В «Стоимости услуг» Яндекс Маркета сверьте услуги продвижения по датам и заказам с отчётом «О платежах».',
  }],
])

export function step61(shop: PulseShop, key: string): { action: string; criterion: string } {
  const market = instructions.get(shop.market)
  const kind = key === 'delivery' ? 'delivery' : /^ads:.+/.test(key) ? 'ads' : null
  if (!market || !kind) return {
    action: 'Уточните площадку и статью расходов в исходном отчёте.',
    criterion: 'Однозначно определены одна площадка и одна статья расходов.',
  }
  const rows = shop.lines.filter(line => line.key === key)
  const line = rows[0]
  const name = kind === 'delivery' ? 'Доставка' : key === 'ads:net' ? 'Реклама, итог' : line?.title?.trim() || key
  const task = market[kind] + (kind === 'ads' ? ' Не складывайте итог с детализацией.' : '')
  if (rows.length !== 1 || !line.ref?.trim() || !shop.periods[0] || !shop.periods[1] ||
      shop.periods.length !== 2 || shop.periods[0] === shop.periods[1] ||
      ![line.before, line.after].every(n => Number.isSafeInteger(n) && n >= 0)) {
    return {
      action: name + ': ' + task + (rows.length > 1 ? ' Устраните повтор статьи.' : ' Подтвердите обе суммы и источник.'),
      criterion: 'Для ' + key + ' есть одна строка со ссылкой и суммами за два разных периода.',
    }
  }
  const before = BigInt(line.before), after = BigInt(line.after)
  const change = after > before ? 'рост на ' + rub(after - before)
    : after < before ? 'снижение на ' + rub(before - after) : 'сумма не изменилась'
  return {
    action: name + ': ' + change + ' по отчётам. ' + task + ' Источник: ' + line.ref + '.',
    criterion: 'Сумма операций с корректировками за ' + shop.periods[0] + ' — ' + rub(before) +
      ', за ' + shop.periods[1] + ' — ' + rub(after) + '. Расхождение в каждом периоде — 0,00 ₽.',
  }
}
