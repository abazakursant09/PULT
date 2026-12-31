const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'

function check(ok: unknown, message = 'Неоднозначная структура книги XLSX.'): asserts ok {
  if (!ok) throw new Error(message)
}

function xml(files: Map<string, Uint8Array>, path: string, ns: string, root: string): Element {
  const bytes = files.get(path)
  check(bytes && bytes.length <= 32 * 1024 * 1024, 'Нет обязательной части XLSX или она слишком велика.')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Проверьте кодировку XML в книге XLSX.')
  }
  check(!/<!DOCTYPE|<!ENTITY/i.test(text), 'Объявления DTD в XLSX не поддерживаются.')
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const top = doc.documentElement
  check(!doc.getElementsByTagNameNS('*', 'parsererror').length &&
    top.namespaceURI === ns && top.localName === root, 'Повреждён XML в книге XLSX.')
  return top
}

function children(node: Element, name: string): Element[] {
  return Array.from(node.children).filter(c => c.namespaceURI === main && c.localName === name)
}

function one(node: Element, name: string): Element {
  const matches = children(node, name)
  check(matches.length === 1)
  return matches[0]
}

function rich(node: Element): string {
  const plain = children(node, 't')
  const runs = children(node, 'r')
  check(plain.length === 1 && !runs.length || !plain.length && runs.length > 0,
    'Неоднозначное текстовое значение в XLSX.')
  return plain.length ? plain[0].textContent ?? '' :
    runs.map(run => one(run, 't').textContent ?? '').join('')
}

function value(cell: Element, strings: string[]): string {
  const type = cell.getAttribute('t') ?? 'n'
  const parts = Array.from(cell.children)
  check(type === 'n' || type === 's' || type === 'inlineStr',
    'В XLSX допустимы только текстовые и числовые ячейки.')
  if (!parts.length && type === 'n') return ''
  check(parts.length === 1)
  if (type === 'inlineStr') return rich(one(cell, 'is'))
  const v = one(cell, 'v')
  check(!v.children.length)
  const raw = (v.textContent ?? '').trim()
  if (type === 's') {
    check(/^(0|[1-9]\d*)$/.test(raw) && Number(raw) < strings.length,
      'Не найдена строка в таблице текстов XLSX.')
    return strings[Number(raw)]
  }
  check(!raw || (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(raw) &&
    Number.isFinite(Number(raw))), 'Недопустимое число в XLSX.')
  return raw
}

function target(link: Element): string {
  const raw = link.getAttribute('Target')
  check(raw && (link.getAttribute('TargetMode') ?? 'Internal') === 'Internal',
    'Внешние ссылки на части книги не поддерживаются.')
  const path = raw.startsWith('/') ? raw.slice(1) : 'xl/' + raw
  check(path.startsWith('xl/') && !/[\\?#%]/.test(path) &&
    path.split('/').every(part => part && part !== '.' && part !== '..'),
  'Некорректный путь внутри XLSX.')
  return path
}

export function sheet(files: Map<string, Uint8Array>): string[][] {
  const book = xml(files, 'xl/workbook.xml', main, 'workbook')
  const tabs = one(book, 'sheets')
  check(tabs.children.length === 1, 'В книге XLSX должен быть ровно один лист.')
  const tab = one(tabs, 'sheet')
  const id = tab.getAttributeNS(rel, 'id')
  check(id && (tab.getAttribute('state') ?? 'visible') === 'visible',
    'Нужен видимый лист с однозначной ссылкой.')
  const links = xml(files, 'xl/_rels/workbook.xml.rels', pkg, 'Relationships')
  const ids = new Set<string>()
  let page: string | undefined
  let shared: string | undefined
  for (const link of Array.from(links.children)) {
    const key = link.getAttribute('Id')
    const type = link.getAttribute('Type')
    check(link.namespaceURI === pkg && link.localName === 'Relationship' && key && !ids.has(key))
    ids.add(key)
    if (type === rel + '/worksheet') {
      check(key === id && !page, 'Не удалось однозначно выбрать лист XLSX.')
      page = target(link)
    } else if (type === rel + '/sharedStrings') {
      check(!shared)
      shared = target(link)
    }
  }
  check(page, 'Не найдена связь с листом XLSX.')
  for (const path of files.keys()) {
    check(!/^xl\/worksheets\/[^/]+\.xml$/i.test(path) || path === page,
      'В книге обнаружен дополнительный лист.')
  }
  const strings = shared ? children(xml(files, shared, main, 'sst'), 'si').map(rich) : []
  const root = xml(files, page, main, 'worksheet')
  check(!root.getElementsByTagNameNS('*', 'f').length, 'Формулы в XLSX не поддерживаются.')
  const data = one(root, 'sheetData')
  const rows: string[][] = []
  let cells = 0
  for (const row of Array.from(data.children)) {
    const index = row.getAttribute('r') ?? ''
    const n = Number(index)
    check(row.namespaceURI === main && row.localName === 'row' && /^[1-9]\d*$/.test(index) &&
      n > rows.length && n <= 50000, 'Проверьте номера строк и размер листа XLSX.')
    while (rows.length < n - 1) rows.push([])
    const result: string[] = []
    for (const cell of Array.from(row.children)) {
      const ref = /^([A-Z]{1,3})([1-9]\d*)$/.exec(cell.getAttribute('r') ?? '')
      check(cell.namespaceURI === main && cell.localName === 'c' && ref && ref[2] === index,
        'Адрес ячейки XLSX не соответствует строке.')
      let col = 0
      for (const letter of ref[1]) col = col * 26 + letter.charCodeAt(0) - 64
      cells += col - result.length
      check(col > result.length && col <= 16384 && cells <= 1000000,
        'Повтор, неверный порядок ячеек или слишком большой лист XLSX.')
      while (result.length < col - 1) result.push('')
      result.push(value(cell, strings))
    }
    rows.push(result)
  }
  return rows
}
