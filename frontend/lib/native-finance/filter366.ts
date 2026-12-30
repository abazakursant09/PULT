import type { Insight } from './types250'

function normalize(value: string): string {
  return value.normalize('NFC').toLowerCase().replace(/ё/g, 'е').trim().replace(/\s+/g, ' ')
}

// Only a complete monetary query may lose thousands separators. Never compact SKU or text.
function rubles(query: string): bigint | null {
  const match = /^([+−-]?)\s*(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d{1,2}))?\s*(?:₽|руб\.?|р\.)?$/.exec(query)
  if (!match) return null
  const cents = BigInt(match[2].replace(/ /g, '') + (match[3] ?? '').padEnd(2, '0'))
  return match[1] === '-' || match[1] === '−' ? -cents : cents
}

export function filter366(lines: Insight[], query: string): Insight[] {
  const term = normalize(query)
  if (!term) return lines
  const quoted = /^(?:"([^"]*)"|«([^»]*)»|“([^”]*)”|„([^“]*)“)$/.exec(term)
  if (quoted) {
    const sku = (quoted[1] ?? quoted[2] ?? quoted[3] ?? quoted[4]).trim()
    return lines.filter(line => !!sku && !!line.sku && normalize(line.sku) === sku)
  }

  const amount = rubles(term)
  return lines.filter(line =>
    (amount !== null && line.amount === amount) ||
    [line.sku, line.store, line.title, line.detail, line.action].some(field =>
      !!field && normalize(field).includes(term)))
}
