import { buy84, buyOption84 } from './buy84'
import type { Econ82 } from './economy82'
import type { Lot85 } from './types85'

export function candidate85(r:Econ82, old?:Econ82):Lot85|string {
  if (!old) return 'Нет предыдущего периода для сравнения продаж.'
  if (!r.sku.trim() || old.sku !== r.sku) return 'Нужен один и тот же SKU в обоих периодах.'
  if (old.period >= r.period) return 'Предыдущий период должен быть раньше текущего.'
  if (!buyOption84(r,old)) {
    // Для упорядоченной пары одного SKU buy84 возвращает причину того же отказа.
    return buy84([old,r],'')[0].action
  }

  // Фильтр подтвердил положительные целые объёмы, вклад, остаток и цену.
  const demand = Math.min(r.qty!,old.qty!)
  const stock = r.stock!
  const max = Number(BigInt(demand)*9n/10n)-stock
  const now = BigInt(r.profit!)/BigInt(r.qty!)
  const before = BigInt(old.profit!)/BigInt(old.qty!)
  const gain = now < before ? now : before
  if (gain === 0n) return 'Меньший вклад на штуку ниже одной копейки. Закупка не включена в расчёт.'
  return {sku:r.sku,max,cost:BigInt(r.unit!),gain,demand,stock}
}
