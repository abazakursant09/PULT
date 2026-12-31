import { unzip } from './unzip230'

// Independent CRC-32 check vector: ASCII "123456789" -> 0xcbf43926.
function stored(paths: string[], size = 9, crc = 0xcbf43926): ArrayBuffer {
  const data: number[] = []
  const encoder = new TextEncoder()
  const word = (n: number) => data.push(n & 255, (n >>> 8) & 255)
  function long(n: number): void {
    word(n)
    word(n >>> 16)
  }
  function common(length: number): void {
    word(20)
    word(0x800)
    word(0)
    long(0)
    long(crc)
    long(9)
    long(size)
    word(length)
    word(0)
  }
  const files = paths.map(path => {
    const name = encoder.encode(path)
    const offset = data.length
    long(0x04034b50)
    common(name.length)
    data.push(...name, ...encoder.encode('123456789'))
    return { name, offset }
  })
  const start = data.length
  for (const { name, offset } of files) {
    long(0x02014b50)
    word(20)
    common(name.length)
    word(0)
    word(0)
    word(0)
    long(0)
    long(offset)
    data.push(...name)
  }
  const length = data.length - start
  long(0x06054b50)
  long(0)
  word(files.length)
  word(files.length)
  long(length)
  long(start)
  word(0)
  return new Uint8Array(data).buffer
}

async function rejects(data: ArrayBuffer, expected = /[А-Яа-яЁё]/): Promise<void> {
  try {
    await unzip(data)
  } catch (error) {
    if (error instanceof Error && expected.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ в распаковке.')
}

async function test(): Promise<void> {
  const path = 'xl/workbook.xml'
  const names = [path, 'xl/worksheets/лист1.xml']
  const files = await unzip(stored(names))
  if (files.size !== names.length) throw new Error('Неверное число записей.')
  for (const name of names) {
    if (new TextDecoder().decode(files.get(name)) !== '123456789') {
      throw new Error('Не совпадают данные: ' + name)
    }
  }
  await rejects(stored([path, path]), /Повтор/)
  await rejects(stored([path], 9, 0), /CRC/)
  await rejects(stored([path], 25 * 1024 * 1024), /лимит/)
  await rejects(stored(Array(513).fill(path)), /число/)
  await rejects(stored([path]).slice(0, -1))
  await rejects(new ArrayBuffer(0))
  for (const invalid of ['../file', '/file', 'xl//a', 'xl/./a', 'xl\\a', 'C:/file']) {
    await rejects(stored([invalid]), /путь/)
  }
  const mismatch = stored([path])
  new Uint8Array(mismatch)[30] ^= 1
  await rejects(mismatch)
}

void test()
