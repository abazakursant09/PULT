import { parse85 } from './budget85'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

const title = 'Эффект после затрат на внедрение'
const percent = (bp:bigint) => (bp / 100n) + ',' + String(bp % 100n).padStart(2,'0') + '%'

function share(value:string):bigint|null {
  const match = /^(0|[1-9]\d?|100)(?:[.,](\d{1,2}))?\s*%?$/.exec(value.trim())
  if (!match) return null
  const bp = BigInt(match[1])*100n + BigInt((match[2] ?? '').padEnd(2,'0'))
  return bp <= 10000n ? bp : null
}

export function value539(row:Insight, cost:string, volume:string):Insight {
  const {store,sku,group,amount} = row
  const scope = {store,sku,group}
  const at = row.detail.indexOf(' Источник: ')
  const source = at < 0 ? '' : row.detail.slice(at)
  const hold = (reason:string, action:string):Insight => ({
    ...scope, status:'hold', amount:null, title:'Окупаемость не рассчитана', detail:reason+source, action,
  })
  if (row.status !== 'model' || typeof amount !== 'bigint' || amount <= 0n || row.title === title)
    return hold('Нужен исходный сценарий с положительным эффектом. Изменение по факту не доказывает выгоду.',
      'Выберите оценку прироста до затрат на внедрение.')
  const expense = typeof cost === 'string' ? parse85(cost) : null
  if (expense === null)
    return hold('Не указана корректная сумма дополнительных затрат в рублях.',
      'Введите только новые расходы за тот же период. Если их нет, укажите 0.')
  const bp = typeof volume === 'string' ? share(volume) : null
  if (bp === null)
    return hold('Не задана доля эффекта, которую рассчитываете получить.',
      'Введите от 0 до 100% с точностью до двух знаков после запятой.')

  // Доля относится к выгоде, не к фиксированным затратам. Порог не занижаем.
  const realized = amount * bp / 10000n
  const net = realized - expense
  const threshold = (expense * 10000n + amount - 1n) / amount
  const exact = amount * bp === expense * 10000n
  const action = threshold > 10000n ? 'Даже 100% эффекта не покроют затраты. Снизьте стоимость внедрения.' :
    net < 0n ? 'При этой доле затраты не покрыты. Пересмотрите расходы до запуска.' :
    net === 0n ? (exact ? 'Точка безубыточности. Запаса на перерасход нет.' : 'Запас меньше копейки. Не рассчитывайте на заметную выгоду.') :
    'Проверьте допущения на малом объёме. После внедрения сверьте эффект и расходы за тот же период.'
  return { ...scope, title, status:'model', amount:net,
    detail:row.title+' · Сценарий: '+percent(bp)+' от '+rub(amount)+' ≈ '+rub(realized)+
      ' (вниз до копейки). Минус внедрение '+rub(expense)+' = '+rub(net,true)+
      '. Для покрытия затрат нужно не менее '+percent(threshold)+
      ' эффекта. Не складывайте с исходной оценкой.'+source,
    action }
}
