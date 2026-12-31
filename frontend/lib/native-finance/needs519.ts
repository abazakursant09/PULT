import type { Shop82 } from './economy82'

export function needs519(shop:Shop82):{title:string;action:string}|null {
  const period = shop.periods.at(-1) ?? shop.partial?.period
  if (!period || !/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(period)) return null
  const rows = shop.native81?.filter(r => r.period === period) ?? []
  if (shop.market === 'wildberries' && shop.partial?.period === period &&
      shop.partial.rows.some(r => r.missing.length > 0)) {
    return {
      title:'WB: отчёт о реализации неполный',
      action:`За ${period} загрузите сводку и детализацию отчёта о реализации XLSX с одним номером отчёта. Сверьте код номенклатуры и количество.`,
    }
  }
  if (shop.market === 'yandex' && rows.some(r => r.qty === null)) {
    return {
      title:'Яндекс Маркет: не подтверждено количество выкупленных товаров',
      action:`За ${period} сверьте отчёт по заказам XLSX: нужны выкупленные штуки по номеру заказа и SKU. Передача в доставку и платёж не подтверждают количество.`,
    }
  }
  if (shop.market !== 'ozon') return null
  const missing = [
    ['net','итог начислений'], ['sales','валовые продажи'], ['commission','комиссия'],
    ['ads','реклама'], ['logistics','логистика'], ['refunds','возвраты'],
  ] as const
  const labels = missing.filter(([key]) => rows.some(r =>
    r[key] === null && !(key === 'refunds' && r.noReturn82)
  )).map(([,label]) => label)
  if (!labels.length) return null
  return {
    title:'Ozon: не подтверждены суммы — '+labels.join(', '),
    action:`За ${period} выгрузите отчёт о начислениях XLSX. Сверьте по SKU «Тип начисления» и «Сумма итого, руб.». Отсутствие строки не означает ноль.`,
  }
}
