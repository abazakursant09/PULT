import type { Order } from './types228'

const sheetNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

// ZIP store: ASCII paths, UTF-8 contents, fixed DOS date (1980-01-01).
const u16 = (n: number) => String.fromCharCode(n & 255, (n >>> 8) & 255)
const u32 = (n: number) => u16(n) + u16(n >>> 16)

function archive(files: Record<string, string>): string {
  const encoder = new TextEncoder()
  let body = ''
  let directory = ''
  for (const [path, xml] of Object.entries(files)) {
    const bytes = encoder.encode(xml)
    let crc = -1
    for (const byte of bytes) {
      crc ^= byte
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
    const header = u16(20) + u16(0) + u16(0) + u16(0) + u16(33) +
      u32(~crc) + u32(bytes.length) + u32(bytes.length) + u16(path.length) + u16(0)
    directory += u32(0x02014b50) + u16(20) + header + u16(0) + u16(0) +
      u16(0) + u32(0) + u32(body.length) + path
    body += u32(0x04034b50) + header + path
    for (let i = 0; i < bytes.length; i += 8192) {
      body += String.fromCharCode(...bytes.subarray(i, i + 8192))
    }
  }
  const count = Object.keys(files).length
  return btoa(body + directory + u32(0x06054b50) + u32(0) + u16(count) +
    u16(count) + u32(directory.length) + u32(body.length) + u16(0))
}

// Explicit inline strings cannot execute as formulas, even with leading '='.
function text(value: string): string {
  const escaped = value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/_x([\da-f]{4})_/gi, '_x005F_x$1_')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return '<c t="inlineStr"><is><t xml:space="preserve">' + escaped + '</t></is></c>'
}

function numeric(value: number, money = false): string {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Некорректная сумма или количество')
  const digits = String(value).padStart(3, '0')
  const amount = money ? digits.slice(0, -2) + '.' + digits.slice(-2) : String(value)
  // Excel numeric cells retain only 15 significant digits.
  if (String(value).length > 15) return text(amount)
  return '<c s="' + (money ? 1 : 0) + '"><v>' + amount + '</v></c>'
}

const money = (value: number) => numeric(value, true)

export function download(order: Order): string {
  let number=0
  const row=(...cells:string[])=>{
    number++
    return '<row r="'+number+'">'+cells.map((c,i)=>c.replace('<c ','<c r="'+String.fromCharCode(65+i)+number+'" ')).join('')+'</row>'
  }
  const rows = [
    row(text('Черновик заказа')),
    row(text('Поставщик'), text(order.name)),
    row(...['Артикул', 'Товар', 'Ед.', 'Количество', 'Цена, ₽', 'Сумма, ₽', 'Упаковка, ₽'].map(text)),
    ...order.lines.map(line => row(text(line.article), text(line.product), text(line.unit),
      numeric(line.qty), money(line.price), money(line.goods), money(line.packing))),
    row(text('Товары'), money(order.goods)),
    row(text('Упаковка'), money(order.packing)),
    row(text('Доставка'), money(order.shipping)),
    row(text('Итого, ₽'), money(order.goods + order.packing + order.shipping)),
  ]
  const cols = [26, 44, 12, 16, 20, 20, 20].map((width, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')
  const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const files = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${relationships}">
      <Relationship Id="rId1" Type="${relNS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${sheetNS}" xmlns:r="${relNS}">
      <sheets><sheet name="Заказ" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${relationships}">
      <Relationship Id="rId1" Type="${relNS}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${relNS}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${sheetNS}">
      <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
      <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="2"><xf xfId="0" numFmtId="0"/><xf xfId="0" numFmtId="2" applyNumberFormat="1"/></cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${sheetNS}"><cols>${cols}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`,
  }
  return 'data:' + mime + '.sheet;base64,' + archive(files)
}
