import { compare86 } from './compare86'
import { flow86 } from './flow86'
import { audit86 } from './audit86'
import type { Cycle86, Result86, Shock86 } from './types86'

const shock: Shock86 = { drop: 0, delay: 0, freight: 0, returns: 0 }
const lot: Cycle86 = { id: 'А', cost: 6000n, gain: 1200n, max: 1, stock: 0,
  demand: 30, days: 30, lead: 4, lag: 1, shipping: 0n }
const fast = { ...lot, id: 'Б', cost: 9000n, lead: 0, lag: 0 }
const cash = 10000n
const horizon = 30

function check(lots: Cycle86[], start: bigint) {
  const result = compare86(lots, start, horizon, shock)
  if (!result) throw Error('Ожидались варианты с закупками.')
  for (const repeat of [true, false]) {
    const winner = repeat ? result.best : result.single
    const options: Result86[] = []
    for (const policy of ['roi', 'speed', 'gain'] as const) {
      const plan = flow86(lots, start, horizon, shock, policy, repeat)
      if (!plan || !plan.trades.length || !audit86(lots, start, horizon, shock, plan))
        throw Error('Нужны три проверяемых варианта.')
      options.push(plan)
      if (plan.gain > winner.gain || (plan.gain === winner.gain && plan.spent < winner.spent))
        throw Error('Приоритет: больший вклад, затем меньшие расходы.')
    }
    if (!options.some(p => p.policy === winner.policy && p.gain === winner.gain && p.spent === winner.spent))
      throw Error('Победитель должен быть из соответствующего режима.')
    if (repeat && (result.plans.length !== 3 || !options.every(p => result.plans.some(r =>
      r.policy === p.policy && r.gain === p.gain && r.spent === p.spent))))
      throw Error('Одноразовые сценарии не должны подменять повторные.')
  }
  return result
}

const tie = check([fast, lot], cash)
if (tie.single.spent !== lot.cost) throw Error('При равном вкладе выбираем меньшие расходы.')
check([lot, { ...fast, gain: 1800n }], cash)
check([{ ...fast, gain: 10n ** 18n }], cash)
const idle=compare86([lot],cash,2,shock,true)
if(!idle||idle.best.trades.length||idle.best.cash!==cash)throw Error('short horizon')
if (compare86([], cash, horizon, shock) !== null || compare86([lot], 1n, horizon, shock) !== null)
  throw Error('Без доступных закупок нет победителя.')
