export type Layout = { supplier: string; headers: string[]; columns: number[] }

// Keep the aliases in parse230 order. Never hide an existing column by renaming another.
const aliases = [
  ['Артикул', 'Артикул поставщика', 'Арт', 'Код товара'],
  ['Единица', 'Ед', 'Ед изм', 'Единица измерения'],
  ['Количество', 'Кол-во', 'Кол во', 'Кол'],
  ['Цена', 'Цена за единицу', 'Цена за ед'],
  ['Сумма', 'Стоимость', 'Сумма строки'],
]

function key(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, 'е').replace(/[.:№]/g, ' ')
    .replace(/,?\s*(?:рублей|руб|₽)\s*$/, '').trim().replace(/\s+/g, ' ')
}

function headerIndex(rows: string[][], supplier: string, columns: number[]): number {
  if (!Array.isArray(rows) || typeof supplier !== 'string' || !supplier || supplier.trim() !== supplier) {
    throw new Error('Укажите поставщика и строки документа.')
  }
  if (!Array.isArray(columns) || columns.length !== aliases.length || new Set(columns).size !== aliases.length) {
    throw new Error('Выберите пять разных столбцов.')
  }
  let found = false
  let index = -1
  for (const [i, row] of rows.entries()) {
    if (!Array.isArray(row) || row.some(cell => typeof cell !== 'string')) {
      throw new Error('Ожидаются текстовые ячейки, строка ' + (i + 1))
    }
    const filled = row.map(cell => cell.trim()).filter(Boolean)
    if (!filled.length) continue
    const label = key(filled[0])
    if (index === -1 && filled.length >= 5) {
      index = i
    } else if ((index === -1 || filled.length === 2) &&
               ['поставщик', 'продавец', 'наименование поставщика'].includes(label)) {
      if (found || index !== -1 || label === 'наименование поставщика' ||
          filled.length !== 2 || filled[1] !== supplier) {
        throw new Error('Поставщик указан неоднозначно или не совпадает с шаблоном.')
      }
      found = true
    } else if (index !== -1 && JSON.stringify(row) === JSON.stringify(rows[index])) {
      throw new Error('Заголовок таблицы повторяется.')
    }
  }
  if (!found || index < 0) throw new Error('Не найдены поставщик или заголовок таблицы.')
  const header = rows[index]
  for (const col of columns) {
    if (!Number.isSafeInteger(col) || col < 0 || !header[col]?.trim()) {
      throw new Error('Выбран пустой или отсутствующий столбец.')
    }
  }
  const seen = new Set<string>()
  header.forEach((cell, col) => {
    if (!cell.trim()) return
    const name = key(cell) || cell.trim().toLowerCase()
    const field = aliases.findIndex(group => group.some(alias => alias.toLowerCase() === name))
    if (seen.has(name) || (field >= 0 && columns[field] !== col)) {
      throw new Error('Повтор или неоднозначное назначение столбца: ' + cell)
    }
    seen.add(name)
  })
  return index
}

export function learn(rows: string[][], supplier: string, columns: number[]): Layout {
  const index = headerIndex(rows, supplier, columns)
  return { supplier, headers: rows[index].slice(), columns: columns.slice() }
}

export function normalize(rows: string[][], layout: Layout): string[][] {
  if (!layout || !Array.isArray(layout.headers)) throw new Error('Некорректный шаблон документа.')
  const index = headerIndex(rows, layout.supplier, layout.columns)
  const header = rows[index]
  if (header.length !== layout.headers.length || Array.from(header).some((cell, i) => cell !== layout.headers[i])) {
    throw new Error('Заголовок документа не совпадает с сохранённым шаблоном.')
  }
  const result = rows.map(row => row.slice())
  layout.columns.forEach((col, field) => { result[index][col] = aliases[field][0] })
  return result
}
