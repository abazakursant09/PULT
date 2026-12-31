import { scenarios } from './scenarios240'
import type { Model } from './types240'

function check(ok: boolean): void {
  if (!ok) throw new Error('Неверный расчёт изменения результата при смене объёма.')
}

const model: Model = { kind: 'price', qty: 10, variable: 100n, fixed: 20n, after: 50n, target: 15n }
const result = scenarios(model)
check(result?.low === 20n && result.base === 30n && result.high === 40n)
check(result?.threshold === 7 && result.lost === 3)

const half = scenarios({ ...model, kind: 'ads', qty: 2, variable: 5n, fixed: 1n, after: 2n })
check(half?.low === 0n && half.base === 2n && half.high === 5n)
const single = scenarios({ ...model, kind: 'freight', qty: 1, after: -5n })
check(single?.low === -15n && single.base === 85n && single.high === 185n)
const below = scenarios({ ...model, after: 81n })
check(below?.base === -1n && below.threshold === null && below.lost === null)

const qty = Number.MAX_SAFE_INTEGER
const large = scenarios({ ...model, qty, variable: BigInt(qty) * 123n })
check(large?.high === (BigInt(qty) + 1n) * 123n - 70n)
for (const bad of [0, -1, 1.5, NaN, Infinity, qty + 1]) {
  check(scenarios({ ...model, qty: bad }) === null)
}
