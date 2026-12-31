import { sheet } from './sheet230'
import { unzip } from './unzip230'

const names = { wildberries: 'Wildberries', ozon: 'Ozon', yandex: 'Яндекс Маркет' }
type Market = keyof typeof names
type Evidence = { markets: Market[]; ids: string[]; uncertain: boolean }
export type Route72 = { blocked: boolean; automatic: boolean; message: string; files: string[] }

// Use field combinations, not filenames, sheet titles or arbitrary numbers.
export function recognize72(rows: string[][]): Evidence {
  const markets = new Set<Market>(), ids = new Set<string>()
  let columns: number[] = [], uncertain = false
  function record(value: string) {
    if (/^[0-9]{1,32}$/.test(value)) ids.add(value)
    else uncertain = true
  }
  for (const row of rows) {
    const cells = row.map(v => v.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' '))
    const fields = cells.map(v => v.slice(v.lastIndexOf('/') + 1).trim())
    const has = (...keys: string[]) => keys.every(k => fields.includes(k))
    if (has('№ отчета', 'тип отчета', 'к перечислению за товар') ||
        has('артикул wb', 'предмет') || has('артикул wb', 'склад')) markets.add('wildberries')
    if (has('id начисления', 'тип начисления', 'дата начисления') ||
        has('sku', 'штрих-код товара', 'реализовано', 'возвращено клиентом')) markets.add('ozon')
    if (has('id магазинов') && (has('id транзакции', 'сумма транзакции') ||
        has('номер заказа', 'ваш sku') || has('дата формирования акта', 'услуга'))) markets.add('yandex')

    const cols = fields.flatMap((v, i) => ['id магазина','id магазинов','идентификатор магазина'].includes(v) ? [i] : [])
    const inline = cells.filter(v => /^(?:id магазина|идентификатор магазина)\s*[:№]?\s*\d/.test(v))
    for (const field of inline) record(field.replace(/^[^0-9]+/, ''))
    if (inline.length && (cols.length || columns.length)) uncertain = true
    if (cols.length) {
      const i = cols[0]
      if (cols.length > 1) uncertain = true
      const scope = cells.length===6 && cells[0]==='площадка' && i===2 && cells[4]==='период'
        && /^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(cells[5])
        && ['wildberries','ozon','yandex'].includes(cells[1])
      if (scope) {
        markets.add(cells[1] as Market)
        record(cells[3])
        columns=[]
      } else if (cells.filter(Boolean).length === 2 && cells[i + 1] && /^[0-9]/.test(cells[i + 1])) {
        record(cells[i + 1])
        columns = []
      } else columns = cols
    } else if (cells.some(Boolean)) {
      for (const column of columns) record(cells[column] ?? '')
    }
  }
  return { markets: [...markets], ids: [...ids], uncertain }
}

export function route72(evidence: Evidence[], market?: string, externalStoreId?: string): Route72 {
  const markets = new Set(evidence.flatMap(e => e.markets))
  const ids = new Set(evidence.flatMap(e => e.ids))
  const files = evidence.map(e => [
    e.markets.map(m => names[m]).join(', ') || 'площадка не определена',
    e.ids.length ? 'ID магазина: ' + e.ids.slice(0, 3).join(', ') : 'ID не определён',
    e.uncertain ? 'нужна ручная проверка' : '',
  ].filter(Boolean).join(' · '))
  const conflict = markets.size > 1 || ids.size > 1
  const mismatch = market && markets.size && !markets.has(market as Market)
  const known = typeof externalStoreId === 'string' && /^[1-9][0-9]{0,31}$/.test(externalStoreId)
  const wrongStore = known && ids.size > 0 && !ids.has(externalStoreId)
  const automatic = known && !!market && files.length > 0 && evidence.every(e =>
    !e.uncertain && e.markets.length === 1 && e.markets[0] === market &&
    e.ids.length === 1 && e.ids[0] === externalStoreId)
  const message = conflict ? 'Разделите файлы: найдены разные площадки или ID магазинов.'
    : mismatch ? 'Площадка не совпадает. Откройте импорт нужного магазина и выберите файлы заново.'
    : wrongStore ? 'ID в отчёте не совпадает с ID открытого магазина. Выберите другой файл или магазин.'
    : automatic ? 'Площадка и ID магазина совпали во всех файлах. Подтверждено автоматически.'
    : 'Не удалось сверить все файлы автоматически. Проверьте площадку и ID магазина в кабинете.'
  return { blocked: !files.length || conflict || !!mismatch || wrongStore, automatic, message, files }
}

export async function inspect72(files: File[], market?: string, externalStoreId?: string): Promise<Route72> {
  const evidence: Evidence[] = []
  for (const file of files) {
    if (!file.size || !/\.xlsx$/i.test(file.name))
      return { blocked: true, automatic: false, message: 'Выберите непустые книги XLSX.', files: [] }
    try {
      const archive = await unzip(await file.arrayBuffer())
      evidence.push(recognize72(sheet(archive)))
    } catch {
      // Unsupported layouts (e.g. multiple sheets) still need the native check.
      evidence.push({ markets: [], ids: [], uncertain: true })
    }
  }
  return route72(evidence, market, externalStoreId)
}
