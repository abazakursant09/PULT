import { cash291 } from './cash291'
import type { Context } from './types250'
import type { PulseShop } from './types'

const period = '2026-02-08/2026-02-14'
const shop: PulseShop = { id: 'test', label: 'Тест', market: 'ozon', revision: '1',
  periods: ['2026-02-01/2026-02-07', period], count: 2, lines: [], suggestions: {} }
const snapshot = { stamp: '1', period, net: 12000, safe: 30000, gap: 0, withdrawal: 10000, missing: [] }
const ctx: Context = { shops: [shop], entries: [], snapshot, goal: 15000n }
function find(title: string, patch: Partial<Context> = {}) {
  const card = cash291({ ...ctx, ...patch }).find(c => c.title.startsWith(title))
  if (!card) throw Error('Нет карточки: ' + title)
  return card
}
if (cash291(ctx).some(c => c.group !== 'Разбор' || c.store !== shop.id || !c.action ||
  c.amount !== null && typeof c.amount !== 'bigint')) throw Error('Формат карточек')
if (find('Чистый').amount !== 12000n || find('Разница').amount !== -3000n) throw Error('Результат и цель')
if (!find('Доля').detail.includes('33,3%')) throw Error('Доля расчётного вывода')
if (find('Чувствительность').amount !== 12000n || find('Чувствительность').status !== 'model') throw Error('До нуля')
for (const change of [{ safe: 0 }, { gap: 1 }, { gap: null }, { withdrawal: null }, { withdrawal: 40000 }]) {
  if (find('Доля', { snapshot: { ...snapshot, ...change } }).detail.includes('%')) throw Error('Ложная ликвидность')
}
for (const invalid of [null, { ...snapshot, net: null }, { ...snapshot, period: shop.periods[0] },
  { ...snapshot, missing: ['Налог'] }, { ...snapshot, net: Number.MAX_SAFE_INTEGER + 1 }]) {
  if (find('Чистый', { snapshot: invalid }).amount !== null ||
      find('Недостающие', { snapshot: invalid }).status !== 'hold') throw Error('Неподтверждённый снимок')
}
const loss = { snapshot: { ...snapshot, net: -500, withdrawal: 0 }, goal: 0n }
if (find('Разница', loss).amount !== -500n || find('Чувствительность', loss).amount !== 0n) throw Error('Убыток')
const multi = cash291({ ...ctx, shops: [shop, { ...shop, id: 'other' }] }).filter(c => c.title === 'Чистый результат')
if (multi.length !== 1 || multi[0].store !== undefined) throw Error('Общий итог нельзя дублировать по магазинам')
