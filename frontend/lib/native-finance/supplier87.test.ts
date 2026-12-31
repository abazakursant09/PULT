import { supplier87 } from './supplier87'

const base = { demand: 100, days: 10, stock: 20, min: 10, pack: 5,
  production: 2, transit: 1, cost: 101n, cash: 10000n }

function check(patch: Partial<typeof base>, qty: number, sales: number) {
  const input = { ...base, ...patch }
  const result = supplier87(input)
  if (typeof result === 'string') throw Error(result)
  if (result.qty !== qty || result.sales !== sales || result.missed !== input.demand - sales ||
      result.spend !== BigInt(qty) * input.cost || result.spend > input.cash ||
      qty % input.pack || (qty > 0 && qty < input.min) || !result.note)
    throw Error('Неверный заказ: ' + result.qty + ', продажи: ' + result.sales)
}

check({}, 70, 90)
check({ stock: 30 }, 70, 100)
check({ stock: 41 }, 55, 96)
check({ stock: 101 }, 0, 100)
check({ demand: 0 }, 0, 0)
check({ production: 0, transit: 0 }, 80, 100)
check({ production: 9 }, 0, 20)
check({ transit: 50, stock: 0 }, 0, 0)
check({ cash: 0n }, 0, 20)
check({ cash: 1515n, min: 11 }, 15, 35)
check({ cash: 1514n, min: 11 }, 0, 20)
check({ cash: 1514n, min: 10 }, 10, 30)
check({ min: 71 }, 0, 20)
check({ pack: 71, min: 0 }, 0, 20)
check({ demand: 10, days: 3, stock: 1, production: 0, transit: 1, min: 0, pack: 1 }, 6, 7)
const big = Number.MAX_SAFE_INTEGER
check({ demand: big, days: big, stock: 0, production: 0, transit: 1, pack: 1,
  cost: 10n ** 20n, cash: BigInt(big) * 10n ** 20n }, big - 1, big - 1)
for (const patch of [{ days: 0 }, { pack: 0 }, { demand: -1 }, { min: -1 }, { stock: 0.5 },
  { production: -1 }, { transit: big + 1 }, { cash: -1n }, { cost: 0n }]) {
  if (typeof supplier87({ ...base, ...patch }) !== 'string') throw Error('Ожидался отказ')
}
