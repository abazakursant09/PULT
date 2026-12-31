import { read66, write66 } from './cost66'
import type { PulseShop } from './types'

const shop: PulseShop = { id: 'A', costScope: 'test', market: 'ozon', label: 'Тест',
  revision: '1', count: 0, periods: [], lines: [], suggestions: {} }
const data = new Map<string, string>()
const disk = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem(key: string, value: string) { data.set(key, value) },
}
function rejects(run: () => void) {
  try { run() } catch { return }
  throw Error('Ожидалась ошибка записи')
}

if (read66(disk, shop, '001') !== null || data.size) throw Error('Чтение не должно создавать цену')
const price = 9007199254740993n
write66(disk, shop, '001', price)
if (read66(disk, { ...shop, revision: '2' }, '001') !== price) throw Error('Потеря точности или привязка к ревизии')
for (const change of [{ id: 'B' }, { costScope: 'other' }, { market: 'yandex' }, { costScope: undefined }]) {
  if (read66(disk, { ...shop, ...change }, '001') !== null) throw Error('Смешаны области хранения')
}
if (read66(disk, shop, '1') !== null) throw Error('Потеряны ведущие нули SKU')
write66(disk, shop, '1', 1n)
for (const bad of [0n, -1n]) rejects(() => write66(disk, shop, '001', bad))
rejects(() => write66(disk, { ...shop, costScope: '' }, '001', price))
rejects(() => write66(disk, shop, ' ', price))
if (read66(disk, shop, '001') !== price) throw Error('Повреждена сохранённая цена')
write66(disk, shop, '001', null)
if (read66(disk, shop, '001') !== null || read66(disk, shop, '1') !== 1n) throw Error('Неверный сброс')

const left = { ...shop, costScope: 'x:y', id: 'z' }
const right = { ...shop, costScope: 'x', id: 'y:z' }
write66(disk, left, '001', 17n)
if (read66(disk, right, '001') !== null) throw Error('Коллизия составного ключа')
for (const raw of ['0', '-5', '1.5', ' 1', '1e3', 'null']) {
  if (read66({ ...disk, getItem: () => raw }, shop, '1') !== null) throw Error('Некорректная цена')
}
const fail = () => { throw Error('Хранилище недоступно') }
if (read66({ ...disk, getItem: fail }, shop, '1') !== null) throw Error('Ошибка чтения')
rejects(() => write66({ ...disk, setItem: fail }, shop, '1', 10n))
rejects(() => write66({ ...disk, setItem: fail }, shop, '1', null))
