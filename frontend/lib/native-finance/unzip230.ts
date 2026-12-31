// Classic single-volume ZIP only. Bound both declared and actual output.
const MiB = 1024 * 1024
const maxArchive = 10 * MiB
const maxEntry = 24 * MiB
const maxTotal = 32 * MiB
const maxEntries = 512

function check(ok: boolean, message = 'Повреждена структура ZIP-архива XLSX.'): void {
  if (!ok) throw new Error(message)
}

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0)
  return n
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255]
  return (crc ^ 0xffffffff) >>> 0
}

async function inflate(data: ArrayBuffer, size: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('Браузер не поддерживает распаковку XLSX.')
  try {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const reader = stream.getReader()
    const result = new Uint8Array(size)
    let offset = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        check(offset + value.length <= size)
        result.set(value, offset)
        offset += value.length
      }
      check(offset === size)
      return result
    } finally {
      await reader.cancel().catch(() => {})
    }
  } catch {
    throw new Error('Не удалось распаковать запись XLSX: проверьте сжатие и размер.')
  }
}

export async function unzip(data: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const length = data.byteLength
  check(length >= 22 && length <= maxArchive, 'Недопустимый размер архива XLSX.')
  const view = new DataView(data)
  const u16 = (p: number) => view.getUint16(p, true)
  const u32 = (p: number) => view.getUint32(p, true)
  let end = length - 22
  const first = Math.max(0, end - 65535)
  while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== length)) end--
  check(end >= first, 'Не найден каталог ZIP-архива XLSX.')
  const count = u16(end + 10)
  const directory = u32(end + 16)
  check(count > 0 && count <= maxEntries, 'Недопустимое число записей XLSX.')
  check(u32(end + 4) === 0 && u16(end + 8) === count && directory + u32(end + 12) === end)

  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  const entries = new Map<string, Uint8Array>()
  const paths = new Set<string>()
  const ranges: [number, number][] = []
  let pos = directory
  let total = 0
  for (let i = 0; i < count; i++) {
    check(pos + 46 <= end && u32(pos) === 0x02014b50)
    const flags = u16(pos + 8), method = u16(pos + 10)
    const crc = u32(pos + 16), packed = u32(pos + 20), size = u32(pos + 24)
    const nameLen = u16(pos + 28), local = u32(pos + 42)
    const next = pos + 46 + nameLen + u16(pos + 30) + u16(pos + 32)
    check(next <= end && u16(pos + 34) === 0 && nameLen > 0 && nameLen <= 1024)
    check((flags & ~0x080e) === 0 && (method === 0 || method === 8),
          'Зашифрованный или неподдерживаемый формат ZIP.')
    total += size
    check(size <= maxEntry && total <= maxTotal, 'Превышен лимит распакованных данных XLSX.')

    const name = new Uint8Array(data, pos + 46, nameLen)
    let path: string
    try {
      path = decoder.decode(name)
    } catch {
      throw new Error('Некорректная кодировка пути в XLSX.')
    }
    const folder = path.endsWith('/')
    const key = (folder ? path.slice(0, -1) : path).normalize('NFC')
    check(!/[\\:\x00-\x1f]/.test(key) && key.split('/').every(s => !!s && s !== '.' && s !== '..'),
          'Недопустимый путь в архиве XLSX.')
    check(!paths.has(key), 'Повтор пути в архиве XLSX.')
    paths.add(key)
    check(!folder || size === 0)

    check(local + 30 <= directory && u32(local) === 0x04034b50)
    check(u16(local + 6) === flags && u16(local + 8) === method && u16(local + 26) === nameLen)
    const start = local + 30 + nameLen + u16(local + 28)
    const stop = start + packed
    check(stop <= directory && name.every((b, j) => b === view.getUint8(local + 30 + j)))
    let limit = stop
    if (flags & 8) {
      check(stop + 12 <= directory)
      const descriptor = u32(stop) === 0x08074b50 ? stop + 4 : stop
      limit = descriptor + 12
      check(limit <= directory && u32(descriptor) === crc && u32(descriptor + 4) === packed &&
            u32(descriptor + 8) === size)
    } else {
      check(u32(local + 14) === crc && u32(local + 18) === packed && u32(local + 22) === size)
    }
    check(ranges.every(([a, b]) => limit <= a || local >= b), 'Пересекающиеся записи XLSX.')
    ranges.push([local, limit])
    check(method !== 0 || packed === size)
    const bytes = method === 0 ? new Uint8Array(data.slice(start, stop))
      : await inflate(data.slice(start, stop), size)
    check(crc32(bytes) === crc, 'Не совпадает контрольная сумма CRC записи XLSX.')
    if (!folder) entries.set(path, bytes)
    pos = next
  }
  check(pos === end)
  return entries
}
