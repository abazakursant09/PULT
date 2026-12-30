import { limit } from './limit240'
import type { Model } from './types240'

const base: Model = { kind: 'price', qty: 10, after: 50n, variable: 100n, fixed: 20n, target: 15n }

function check(change: Partial<Model>, expected: number | null): void {
  const model = { ...base, ...change }
  const { threshold, lost } = limit(model)
  if (threshold !== expected || lost !== (expected === null ? null : model.qty - expected)) {
    throw new Error('Неверный порог объёма продаж или допустимое снижение.')
  }
  if (threshold !== null) {
    const need = (model.after + model.fixed) * BigInt(model.qty)
    if (BigInt(threshold) * model.variable < need ||
        (threshold > 1 && BigInt(threshold - 1) * model.variable >= need)) {
      throw new Error('Порог должен быть минимальным без округления вклада.')
    }
  }
}

check({}, 7)
check({ kind: 'ads', after: 51n, target: 0n }, 8)
check({ kind: 'freight', after: 80n }, 10)
check({ after: 81n }, null)
check({ after: -20n }, 1)
check({ after: -21n }, 1)
check({ after: -9n }, 2)
check({ qty: 1 }, 1)
// 2/3 копейки нельзя округлять до целой копейки перед сравнением.
check({ qty: 3, after: 1n, variable: 2n, fixed: 0n }, 2)
check({ qty: 3, after: 2n, variable: 5n, fixed: 0n }, 2)
check({ qty: Number.MAX_SAFE_INTEGER, after: 10n ** 40n - 1n,
  variable: 10n ** 40n, fixed: 0n }, Number.MAX_SAFE_INTEGER)
for (const qty of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) check({ qty }, null)
check({ variable: 0n, after: -100n }, null)
check({ variable: -1n }, null)
check({ fixed: -1n }, null)
check({ target: -1n }, null)
check({ after: 1 as unknown as bigint }, null)
check({ kind: 'unknown' as Model['kind'] }, null)
