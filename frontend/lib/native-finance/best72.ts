import { conflict71 } from './conflict71'
import type { Insight } from './types250'

export function best72(sections: {name:string; rows:Insight[]}[]): Insight[] {
  // Поставка из options62 не входит в планы conflict71. Проверяем её как закупку.
  const supply = sections.flatMap(s => s.name === 'Варианты действий'
    ? s.rows.filter(r => r.title === 'Поставка' && r.status === 'model') : [])
  const losses = sections.flatMap(s => s.name === 'Потери ассортимента'
    ? s.rows.filter(r => r.title === 'Отрицательный вклад' && r.status === 'fact') : [])
  const inputs = losses.length ? [...sections, {name:'Убыточные товары', rows:losses}] : sections
  const resolved = conflict71(inputs)
  const unsafeSupply = supply.length > 0 && conflict71([...inputs, {name:'Бюджет закупки', rows:supply}])
    .issues.some(r => r.status === 'hold')
  const blocked = unsafeSupply || resolved.issues.length > 0 || sections.some(({name, rows}) =>
    rows.some(r => r.title === 'Закупку и развитие отложить' ||
      (name === 'Согласованность решений' && r.title !== 'Нет приостановленных решений') ||
      (name === 'Сверка сумм' && r.status !== 'fact')))
  const candidates: Insight[] = []
  for (const {name, rows} of resolved.sections) for (const r of rows) {
    if (typeof r.amount !== 'bigint' || !r.amount || !r.action.trim() || r.status === 'hold' ||
        /черновик/i.test(r.title) || (blocked && (/закуп|поставк/i.test(r.title) ||
          /закупить|увеличить закупку|заказать|развивать/i.test(r.action)))) continue
    if (r.status === 'model') {
      if (r.amount < 0n) continue
      if (name === 'Отдача закупки' && r.title === 'Затраты и отдача закупки') {
        candidates.push({...r, action:'До заказа сверьте спрос, остатки и резерв. ' + r.action})
      } else if (r.store?.trim() && r.sku?.trim() && (name === 'Где сэкономить' ||
          (name === 'Варианты действий' && ['Цена','Реклама','Поставка','Ассортимент'].includes(r.title)))) {
        candidates.push(r)
      }
      continue
    }
    if (!r.store?.trim()) continue
    if (name === 'Потери ассортимента' && r.title === 'Отрицательный вклад' && r.amount < 0n) {
      candidates.push(r)
    } else if ((name === 'Потери по товарам' || name === 'Потери ассортимента') && r.amount < 0n) {
      candidates.push({...r, status:'check', detail:'Снижение вклада, не сумма экономии. ' + r.detail})
    } else if ((name === 'Компенсации' && r.status === 'fact' && r.amount > 0n) ||
        (name === 'Проверка списаний' && r.status === 'check') ||
        (['Убыточные товары','Рейтинг товаров'].includes(name) && r.amount < 0n)) {
      candidates.push(r)
    }
  }
  // Сравниваем масштаб решений, не суммируем альтернативы и повторные представления.
  const magnitude = (r: Insight) => r.amount! < 0n ? -r.amount! : r.amount!
  candidates.sort((a,b) => magnitude(a) === magnitude(b)
    ? Number(a.status === 'model') - Number(b.status === 'model')
    : magnitude(a) > magnitude(b) ? -1 : 1)
  const unique = new Map<string, Insight>()
  for (const r of candidates) {
    const key = JSON.stringify([r.store, r.sku || r.title])
    if (!unique.has(key)) unique.set(key, r)
    if (unique.size === 3) break
  }
  return [...unique.values()]
}
