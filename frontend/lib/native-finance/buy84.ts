import type { Econ82 } from './economy82'
import type { Option84 } from './options84'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'

const positive = (x:number|null):x is number => x !== null && Number.isSafeInteger(x) && x > 0

function scenario(r:Econ82, old?:Econ82):string | {option:Option84; detail:string} {
  if (!old || !r.sku.trim() || r.sku !== old.sku || ![old,r].every(x => x.refs.some(s => s.trim())))
    return 'Нужны две выгрузки одного SKU со ссылками на строки отчётов.'
  if (old.barcode !== r.barcode || old.pack !== r.pack)
    return 'Сверьте штрихкод и упаковку: вариант товара изменился.'
  try {
    normalize([old.period,r.period],[])
  } catch {
    return 'Сравните непересекающиеся периоды равной длины или два полных месяца.'
  }
  if (r.stock === 0 || old.stock === 0)
    return 'При нулевом остатке продажи могут быть ограничены наличием. Проверьте спрос в дни с товаром.'
  if (!positive(r.stock)) return 'Подтвердите остаток товара на конец текущего периода.'
  if (r.reason || old.reason) return r.reason || old.reason
  if (!positive(r.qty) || !positive(old.qty) || !positive(r.sales) || !positive(old.sales) ||
      !positive(r.profit) || !positive(old.profit))
    return 'Нужны продажи в штуках и рублях и положительная маржа в обоих периодах.'
  if (!positive(r.unit) || r.unit !== old.unit)
    return 'Подтвердите одинаковую закупочную цену за штуку в обоих периодах.'

  const demand = BigInt(Math.min(r.qty,old.qty)), stock = BigInt(r.stock)
  const buy = demand-stock
  if (buy <= 0n) return 'Остаток покрывает меньший объём продаж. Проверьте спрос до нового заказа.'
  const stressed = demand*9n/10n-stock
  if (stressed <= 0n) return 'При падении спроса на 10% хватит остатка. Отложите заказ до подтверждения спроса.'
  const a = BigInt(old.profit), b = BigInt(r.profit), n = BigInt(old.qty), m = BigInt(r.qty)
  const contribution = (qty:bigint) => a*m < b*n ? round(a*qty,n) : round(b*qty,m)
  const effect = contribution(buy), stress = contribution(stressed)
  if (stress <= 0n) return 'При снижении спроса на 10% дополнительный вклад меньше копейки. Сверьте расходы.'
  const capital = buy*BigInt(r.unit)
  const action = 'Подтвердите спрос, закупочную цену '+rub(BigInt(r.unit))+' за штуку и бюджет на '+buy+' шт.'
  return {option:{label:'Закупка',effect,stress,capital,action},
    detail:'Продажи: '+old.qty+' → '+r.qty+' шт. При повторении меньшего объёма: '+demand+
      ' − остаток '+stock+' = закупка '+buy+' шт. Нужно '+rub(capital)+'. При прежней цене закупки и меньшем из двух вкладов на штуку дополнительные продажи дадут '+
      rub(effect)+'. При падении спроса на 10%: дополнительно '+stressed+' шт., вклад '+rub(stress)+
      '. В остатке партии: '+(buy-stressed)+' шт.'}
}

export function buyOption84(r:Econ82, old?:Econ82):Option84|null {
  const result = scenario(r,old)
  return typeof result === 'string' ? null : result.option
}

export function buy84(rows:Econ82[], store:string):Insight[] {
  const [current,previous] = [...new Set(rows.map(r=>r.period))].sort().reverse()
  const groups = new Map<string,Econ82[]>()
  for (const r of rows) {
    if (r.period !== current && r.period !== previous) continue
    const group = groups.get(r.sku) ?? []
    group.push(r)
    groups.set(r.sku,group)
  }
  const result:Insight[] = []
  for (const [sku,items] of groups) {
    const now = items.filter(r=>r.period === current)
    if (!now.length) continue
    const old = items.filter(r=>r.period === previous)
    const calc = now.length !== 1 || old.length > 1 ? 'Сверьте повторные строки SKU за период.' :
      scenario(now[0],old[0])
    const refs = [...new Set(items.flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
    const dates = (old.length ? previous+' → ' : '')+current+' · '
    result.push({store,sku,group:'Разбор',title:'Закупка под повторный спрос',amount:null,
      status:typeof calc === 'string' ? 'hold' : 'model',
      detail:dates+(typeof calc === 'string' ? 'Закупка не рассчитана.' : calc.detail)+
        (refs.length ? ' Источник: '+refs.join('; ') : ''),
      action:typeof calc === 'string' ? calc : calc.option.action})
  }
  return result
}
