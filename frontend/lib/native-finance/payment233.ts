import type { Order } from './types228'

type Kopecks = Order['goods']
type Payment = {
  label: string
  now: Kopecks
  later: Kopecks
  interest: Kopecks
  fee: Kopecks
  total: Kopecks
}

function rounded(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator
}

export function payment(cost: number, days: number, bps: number, delay: number, fee: number): Payment[] {
  if (![cost, days, bps, delay, fee].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Сумма, сроки и ставки должны быть целыми неотрицательными числами в безопасном диапазоне.')
  }
  const principal = BigInt(cost)
  const remaining = BigInt(Math.max(0, days - delay))

  function plan(label: string, deferred: bigint): Payment {
    const now = principal - deferred
    const charge = rounded(deferred * BigInt(fee), 10_000n)
    // The fee is paid with the deferred principal. Round interest once per plan.
    const weighted = now * BigInt(days) + (deferred + charge) * remaining
    const interest = rounded(weighted * BigInt(bps), 365n * 10_000n)
    const total = principal + charge + interest
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error('Итоговая сумма превышает предел точного расчёта в копейках.')
    }
    return {
      label, now: Number(now), later: Number(deferred), interest: Number(interest),
      fee: Number(charge), total: Number(total),
    }
  }

  return [
    plan('Полная предоплата', 0n),
    plan('Половина сразу, остаток с отсрочкой', principal / 2n),
    plan('Полная отсрочка', principal),
  ].sort((a, b) => a.total - b.total)
}
