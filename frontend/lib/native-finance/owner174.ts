import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'
import { owner169 } from './owner169'
import { compute82 } from './profit82'

const levers = [
  ['logistics', 'Логистика', 'тариф, габариты и маршрут в строках доставки'],
  ['commission', 'Комиссия', 'категорию, ставку и базу комиссии в отчёте'],
  ['ads', 'Реклама', 'выкупы и вклад против сопоставимой группы без рекламы'],
] as const

export function owner174(g:Group85, sections:Insight[][], disk?:Pick<Storage,'getItem'>):Insight[] {
  const [finding] = owner169(g, sections, disk)
  const store = g.shop.id
  const sku = finding?.sku
  const row = g.current.find(r => r.sku === sku)
  const old = sku ? g.before.get(sku) : undefined
  const evidence = row ? [...(old?.refs ?? []), ...row.refs] : [...g.before.values(), ...g.current].flatMap(r => r.refs)
  const refs = [...new Set(evidence.map(s => s.trim()).filter(Boolean))]
  const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
  const span = g.shop.periods.join(' → ') + ' · '
  const scope = { store, sku, group:'Разбор', amount:null }
  const hold = (detail:string, action:string):Insight[] => [{ ...scope, status:'hold',
    title:'План снижения затрат отложен', detail:span + detail + source, action }]
  if (!finding || finding.status !== 'model' || finding.amount === null || !row || !old)
    return hold('Нет подтверждённого роста управляемой статьи.', finding?.action ?? 'Сверьте обе выгрузки.')

  // owner169 exposes the lever in its title; never extract money from formatted text.
  const lever = levers.find(([,name]) => finding.title === name + ' · ' + sku)
  if (!lever || row.profit === null || !row.qty ||
      [old,row].some(r => compute82(r).profit !== r.profit))
    return hold('Не сходится вклад по SKU.', 'Сверьте начисления, себестоимость и дополнительные расходы.')
  const [field,label,check] = lever
  const expense = row[field]
  if (expense === null || finding.amount <= 0n || finding.amount > BigInt(expense))
    return hold('Не подтверждён расход.', 'Сверьте сумму статьи по исходным строкам.')

  const qty = BigInt(row.qty), profit = BigInt(row.profit), paid = BigInt(expense)
  const ceiling = paid + profit
  const facts = span + label + ': ' + rub(paid) + ' за ' + qty + ' шт. Вклад ' + rub(profit) + '. '
  if (ceiling < 0n) return hold(facts + 'Даже без этой статьи до нуля не хватает ' + rub(-ceiling) + '.',
    'Сначала сверьте ' + check + '. Не финансируйте тест: пересмотрите цену и закупку.')

  const priorRate = paid - finding.amount
  const target = priorRate < ceiling ? priorRate : ceiling
  const unit = target / qty
  const spend = unit * qty
  const needed = paid - spend
  const tighter = priorRate > ceiling ? ' Прежнего уровня недостаточно: нужно ещё ' + rub(priorRate-ceiling) + '.' : ''
  return [{ ...scope, status:'model', title:label + ' · план для ' + sku,
    detail:facts + 'Для безубыточности расход не выше ' + rub(ceiling) + '. При прежнем уровне — ' +
      rub(priorRate) + '.' + tighter + ' Цель: до ' + rub(unit) + '/шт., всего до ' + rub(spend) +
      '. Требуемое снижение ' + rub(needed) + '. При тех же продажах и прочих затратах.' + source,
    action:'Сначала сверьте ' + check + '. Меняйте только эту статью.' },
  { ...scope, status:'model', title:'Проверка результата · ' + sku,
    detail:row.period + ' · База для следующего сопоставимого периода: ' + qty +
      ' шт. Успех: расход до ' + rub(spend) + ' и вклад не ниже ' + rub(profit + needed) +
      '. Разница не доказывает эффект действия.' + source,
    action:'Стоп: расход выше ' + rub(spend) + ' или вклад ниже цели. При изменении выкупов или цены пересчитайте пороги.' }]
}
