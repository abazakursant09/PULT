import type { Live } from './types229'

const DAY = 86_400_000

function day(value: string): number {
  const time = Date.parse(value)
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error('Укажите существующую дату в формате ГГГГ-ММ-ДД.')
  }
  return time / DAY
}

type Entry = { index: number; expected: string | null; late: number | null; label: string }

export function dates(rows: Live[], today: string): Entry[] {
  const now = day(today)
  const history = new Map<string, number[]>()
  const parsed = rows.map(({ order, date, due, closed }) => {
    const start = day(date)
    const deadline = due === null ? null : day(due)
    const end = closed === null ? null : day(closed)
    if ((deadline !== null && deadline < start) || (end !== null && (end < start || end > now))) {
      throw new Error('Проверьте даты заказа, согласованного срока и закрытия.')
    }
    if (end !== null) {
      const samples = history.get(order.name) ?? []
      samples.push(end - start)
      history.set(order.name, samples)
    }
    return { start, deadline, end }
  })
  const medians = new Map<string, number>()
  for (const [supplier, samples] of history) {
    samples.sort((a, b) => a - b)
    const mid = Math.floor(samples.length / 2)
    medians.set(supplier, samples.length % 2 ? samples[mid] : Math.ceil((samples[mid - 1] + samples[mid]) / 2))
  }

  const entries = rows.map(({ order, due }, index) => {
    const { start, deadline, end } = parsed[index]
    const late = deadline === null ? null : Math.max(0, (end ?? now) - deadline)
    let expected = due
    let label = 'Срок не согласован, нет истории поставщика'
    if (end !== null) {
      label = deadline === null ? 'Закрыт без согласованного срока' : 'Закрыт в срок'
    } else if (deadline !== null) {
      label = deadline === now ? 'Срок сегодня' : 'Согласованный срок'
    } else {
      const days = medians.get(order.name)
      if (days !== undefined) {
        const iso = new Date((start + days) * DAY).toISOString()
        if (iso.startsWith('+')) throw new Error('Прогноз выходит за допустимый диапазон дат.')
        expected = iso.slice(0, 10)
        label = 'Прогноз по медиане закрытых заказов поставщика, не согласованный срок'
      }
    }
    if (late) label = (end === null ? 'Просрочка' : 'Закрыт с просрочкой') + ': ' + late + ' дн.'
    return { index, expected, late, label }
  })
  return entries.sort((a, b) => {
    const closedA = rows[a.index].closed
    const closedB = rows[b.index].closed
    const first = closedA ?? a.expected
    const second = closedB ?? b.expected
    if ((closedA === null) !== (closedB === null)) return closedA === null ? -1 : 1
    if (first === second) return a.index - b.index
    return first === null || (second !== null && first > second) ? 1 : -1
  })
}
