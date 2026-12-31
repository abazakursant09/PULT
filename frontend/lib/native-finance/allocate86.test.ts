import { allocate86 } from './allocate86'
import { days86 } from './days86'
import type { Cycle86, Policy86, Shock86 } from './types86'

const calm: Shock86 = { drop: 0, delay: 0, freight: 0, returns: 0 }
const base: Cycle86 = { id: 'a', cost: 60n, gain: 30n, max: 1, stock: 0, demand: 10,
  days: 10, lead: 0, lag: 0, shipping: 10n }
const lots = [{ ...base, lag: 10 }, { ...base, id: 'b', gain: 25n },
  { ...base, id: 'c', cost: 100n, gain: 40n, lag: 5 }]
function check(policy: Policy86, expected: string) {
  const result = allocate86(lots, 100n, 30, new Set(), calm, policy)
  if (result.join() !== expected) throw Error('Приоритет ' + policy + ': ' + result)
}
check('roi', '1,0,0')
check('speed', '0,1,0')
check('gain', '0,0,1')

const batch = { ...base, max: 7, stock: 3, lead: 1, lag: 2 }
for (const first of [true, false]) {
  const ids = new Set(first ? [batch.id] : [])
  for (const shock of [calm, { ...calm, delay: 2 }]) {
    for (const left of [0, 1, 5, 7, 9, 12, 30]) {
      let expected = 0
      for (let n = 1; n <= batch.max; n++) {
        const time = days86(batch, n, first, shock)
        if (time && time.paid <= left && BigInt(n) * batch.cost <= 359n) expected = n
      }
      const [actual] = allocate86([batch], 359n, left, ids, shock, 'roi')
      if (actual !== expected || ids.has(batch.id) !== first) throw Error('Срок, остаток или бюджет')
    }
  }
}
const mix = [{ ...base, id: 'z' }, base, { ...base, id: 'd', cost: 40n, gain: 1n, max: 3 }]
if (allocate86(mix, 100n, 30, new Set(), calm, 'roi').join() !== '0,1,1' || mix[0].id !== 'z')
  throw Error('Порядок индексов, равный приоритет и остаток денег')
const bad = [{ ...base, gain: 0n }, { ...base, gain: -1n }, { ...base, max: 0 }, { ...base, lag: 50 }]
if (allocate86(bad, 500n, 30, new Set(), calm, 'gain').some(Boolean)) throw Error('Невыгодные или поздние партии')
const big = 10n ** 20n
const exact = [{ ...base, cost: big + 1n }, { ...base, id: 'b', cost: big }]
if (allocate86(exact, big + 1n, 30, new Set(), calm, 'roi').join() !== '0,1')
  throw Error('Разница в одну копейку при сравнении доходности')
