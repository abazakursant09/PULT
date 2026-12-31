import { download } from './export228'
import type { Order } from './types228'

const order: Order = {
  name: 'Поставщик & Ко',
  lines: [{
    supplier: 'Поставщик & Ко', article: '000123', unit: 'шт.', price: 1005,
    minimum: 1, ref: 'internal-only', product: '=1+2</t><f>1</f>\u0000',
    qty: 3, good: 2, goods: 3015, packing: 1,
  }],
  goods: 3015, packing: 1, shipping: 104,
}

const url = download(order)
const prefix = 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'
if (!url.startsWith(prefix) || url !== download(order)) throw new Error('Expected deterministic XLSX URL')
const bytes = Uint8Array.from(atob(url.slice(prefix.length)), c => c.charCodeAt(0))
const view = new DataView(bytes.buffer)
const decoder = new TextDecoder()
const end = bytes.length - 22
if (view.getUint32(end, true) !== 0x06054b50) throw new Error('Missing ZIP footer')
const files = new Map<string, string>()
let cursor = view.getUint32(end + 16, true)
for (let i = 0; i < view.getUint16(end + 10, true); i++) {
  if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error('Invalid central directory')
  const size = view.getUint32(cursor + 24, true)
  const length = view.getUint16(cursor + 28, true)
  const path = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + length))
  const local = view.getUint32(cursor + 42, true)
  if (view.getUint32(local, true) !== 0x04034b50 || view.getUint16(local + 8, true) !== 0) {
    throw new Error('Expected stored entry: ' + path)
  }
  const start = local + 30 + length
  files.set(path, decoder.decode(bytes.subarray(start, start + size)))
  cursor += 46 + length
}
if (cursor !== end) throw new Error('Incorrect directory length')
for (const path of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml',
  'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) {
  if (!files.has(path)) throw new Error('Missing ' + path)
}
const sheet = files.get('xl/worksheets/sheet1.xml')!
for (const literal of ['Поставщик &amp; Ко', '000123', '=1+2&lt;/t&gt;&lt;f&gt;1&lt;/f&gt;']) {
  if (!sheet.includes(' t="inlineStr"><is><t xml:space="preserve">' + literal + '</t>')) {
    throw new Error('Expected literal text: ' + literal)
  }
}
for (const amount of ['10.05', '30.15', '0.01', '1.04', '31.20']) {
  if (!sheet.includes('<v>' + amount + '</v>')) throw new Error('Missing amount: ' + amount)
}
if (/<f[ >]|internal-only|\u0000/.test(sheet)) throw new Error('Unexpected formula or private field')
