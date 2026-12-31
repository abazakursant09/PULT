import { rubles } from './conditions228'
import type { Event234 } from './types234'

const header = ['Площадка', 'ID магазина', 'ID выплаты', 'Дата выплаты', 'К перечислению', 'Статус']
const markets = new Map([
  ['wildberries', 'wildberries'], ['WB', 'wildberries'],
  ['ozon', 'ozon'], ['Ozon', 'ozon'],
  ['yandex', 'yandex'], ['Яндекс Маркет', 'yandex'],
])

function identifier(value: string): boolean {
  return typeof value === 'string' && /^[\p{L}\p{N}._-]+$/u.test(value) && /[\p{L}\p{N}]/u.test(value)
}

function payoutDate(value: string, line: number): string {
  const iso = value.replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, '$3-$2-$1')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000-') ||
      !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) {
    throw new Error('Некорректная дата выплаты, строка ' + line)
  }
  return iso
}

export function income(rows: string[][], stores: { market: string; store: string }[]): Event234[] {
  if (!Array.isArray(rows) || !Array.isArray(rows[0]) || rows[0].length !== header.length ||
      !header.every((name, i) => rows[0][i] === name)) {
    throw new Error('Заголовок отчёта о выплатах не совпадает с образцом.')
  }
  if (rows.length < 2) throw new Error('В отчёте нет выплат.')
  if (!Array.isArray(stores)) throw new Error('Не задан список магазинов.')
  const allowed = new Set<string>()
  for (const pair of stores) {
    if (!pair || !markets.has(pair.market) || markets.get(pair.market) !== pair.market || !identifier(pair.store)) {
      throw new Error('Проверьте площадку и ID магазина в списке магазинов.')
    }
    const key = JSON.stringify([pair.market, pair.store])
    if (allowed.has(key)) throw new Error('Магазин повторяется в списке площадки.')
    allowed.add(key)
  }

  const events: Event234[] = []
  const seen = new Set<string>()
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    const line = i + 1
    if (!Array.isArray(row) || row.length !== header.length ||
        !header.every((_, j) => typeof row[j] === 'string' && row[j] && row[j] === row[j].trim())) {
      throw new Error('Проверьте заполнение строки ' + line)
    }
    const [source, store, payout, day, price, status] = row
    const market = markets.get(source)
    if (!market || !allowed.has(JSON.stringify([market, store]))) {
      throw new Error('Площадка и магазин не найдены в списке, строка ' + line)
    }
    if (status !== 'Подтверждено') throw new Error('Выплата не подтверждена, строка ' + line)
    if (!identifier(payout)) throw new Error('Неоднозначный ID выплаты, строка ' + line)
    const id = JSON.stringify(['receipt', market, store, payout])
    if (seen.has(id)) throw new Error('Повтор ID выплаты в магазине, строка ' + line)
    seen.add(id)
    const amount = rubles(price)
    if (amount <= 0) throw new Error('Сумма выплаты должна быть положительной, строка ' + line)
    events.push({ id, date: payoutDate(day, line), amount, kind: 'receipt',
      label: source + ' · магазин ' + store + ' · выплата ' + payout + ' · строка ' + line })
  }
  return events
}
