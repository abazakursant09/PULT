import type {Econ82} from './economy82'

function span(period:string) {
  if (!/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(period)) return null
  const [start,end] = period.split('/')
  const a = Date.parse(start), b = Date.parse(end)
  if (!(a <= b) || new Date(a).toISOString().slice(0,10) !== start ||
      new Date(b).toISOString().slice(0,10) !== end) return null
  return {start,end,days:BigInt((b-a)/86400000+1)}
}

// Общий знаменатель для дневных скоростей месяцев длиной 28–31 день.
const scale = 28n*29n*30n*31n
const min = (a:bigint,b:bigint) => a < b ? a : b
const max = (a:bigint,b:bigint) => a > b ? a : b
const monthId = (date:string) => Number(date.slice(0,4))*12 + Number(date.slice(5,7))

export function demand87(history:Econ82[], target:string):{low:number;base:number;high:number;note:string}|string {
  const goal = span(target)
  if (!goal) return 'Укажите корректные даты начала и конца прогноза.'
  const months = new Map<number,{row:Econ82;rate:bigint}>()
  for (const row of history) {
    const p = span(row.period)
    if (!p || p.end >= goal.start || !p.start.endsWith('-01') ||
        p.start.slice(0,7) !== p.end.slice(0,7) ||
        new Date(Date.parse(p.end)+86400000).getUTCDate() !== 1) continue
    const id = monthId(p.start)
    if (months.has(id)) return 'Сверьте повторные строки товара за один месяц.'
    if (!row.sku.trim() || !row.refs.some(ref=>ref.trim()) || row.qty === null ||
        !Number.isSafeInteger(row.qty) || row.qty < 0)
      return 'Подтвердите количество продаж и источник за '+p.start.slice(0,7)+'.'
    months.set(id,{row,rate:BigInt(row.qty)*scale/p.days})
  }
  const ids = [...months.keys()].sort((a,b)=>b-a)
  if (ids.length < 2) return 'Нужны минимум два полных месяца продаж до начала прогноза.'
  const last = months.get(ids[0])!
  for (const {row} of months.values()) {
    if (row.sku !== last.row.sku || row.pack !== last.row.pack || row.barcode !== last.row.barcode)
      return 'Сверьте SKU, штрихкод и упаковку: нужны данные одной позиции.'
  }
  if (last.row.stock === 0) return 'Нулевой остаток в последнем месяце: проверьте дни наличия товара.'

  const notes:string[] = []
  const recent = ids.slice(0,3).map(id=>months.get(id)!.rate)
  const [now,prior] = recent
  const sorted = recent.slice().sort((a,b)=>a<b ? -1 : a>b ? 1 : 0)
  // Для двух месяцев сохраняем половины до итогового округления.
  const center2 = recent.length === 2 ? now+prior : 2n*sorted[1]
  let base2 = min(2n*now,center2)
  let high = sorted[sorted.length-1]
  const low = sorted[0]
  if (now < prior) notes.push('Продажи в день снизились: база не выше последнего темпа.')
  else if (now > prior) notes.push('Рост не продолжаем автоматически.')
  if (high > 2n*low) {
    notes.push('Резкий разброс продаж: проверьте акции и перебои поставок.')
    if (recent.length === 2) base2 = 2n*low
    else high = min(high,2n*sorted[1])
  }

  // Сезонный ориентир — только два предыдущих одноимённых месяца.
  const id = monthId(goal.start)
  const year = months.get(id-12), twoYears = months.get(id-24)
  if (monthId(goal.end) === id && year && twoYears && months.size >= 24 &&
      ids.slice(0,24).every((m,i)=>m === id-1-i) &&
      max(year.rate,twoYears.rate) <= 2n*min(year.rate,twoYears.rate)) {
    const seasonal2 = year.rate+twoYears.rate
    base2 = min(2n*now,max(2n*low,min(2n*high,(base2+seasonal2)/2n)))
    notes.push('Учтены продажи того же месяца за два прошлых года в пределах недавнего диапазона.')
  } else notes.push('Сезонность не учтена: нет двух сопоставимых годовых циклов для интервала.')
  if (ids.length === 2) notes.push('Только два месяца наблюдений.')
  if (ids[0] !== id-1 || ids.some((m,i)=>m !== ids[0]-i)) notes.push('В истории есть пропуски.')
  notes.push('Пересчёт на '+goal.days+' дн. Дни наличия неизвестны: продажи не равны полному спросу.')
  const upper = (high*goal.days+scale-1n)/scale
  if (upper > BigInt(Number.MAX_SAFE_INTEGER)) return 'Проверьте объёмы продаж и длину прогноза.'
  return {low:Number(low*goal.days/scale),base:Number((base2*goal.days+scale)/(2n*scale)),
    high:Number(upper),note:notes.join(' ')}
}
