import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { owner204 } from './owner204'
import { pilot259 } from './pilot259'
import { formatDriverMoney as rub } from './money'

export function pilot264(g:Group85, sections:Insight[][], disk?:Pick<Storage,'getItem'>):Insight[] {
  const { id:store, periods } = g.shop
  const period = periods[1]
  const scope = {store, group:'Сводка собственника'}
  const items = new Map(g.current.map(r=>[r.sku,r]))
  const local = (i:number) => (sections[i] ?? []).filter(r=>r.store===store && r.action.trim() &&
    (!r.sku || items.has(r.sku)) && (!period || r.detail.includes(period)))
  const [guide] = pilot259(g,sections,disk)
  const [calendar] = owner204(g,sections,disk)
  const date = calendar.status==='check' ? calendar.title : 'Повторите проверку после исправления выгрузки.'
  const block = (row:Insight):Insight[] => [{
    ...scope, sku:row.sku, title:row.title, status:'hold', amount:null,
    detail:row.detail, action:row.action+' '+date,
  }]
  if (guide.status==='hold') return block(guide)
  if (calendar.status==='hold') return block(calendar)
  const step = local(56)[0] ?? guide
  if (step.status==='hold') return block(step)
  const owner = local(54).filter(r=>!r.sku)
  if (owner.length>1) return block({ ...guide, title:'Сверьте итог магазина',
    detail:period+' · Несколько версий расчёта.', action:'Оставьте одну версию общих расходов.' })
  const summary=owner[0]
  if (summary?.status==='hold') return block(summary)

  const supported = (i:number) => local(i).filter(r=>r.sku && / Источник: \S/.test(r.detail))
  const tracked = supported(50).find(r=>r.status==='fact' && typeof r.amount==='bigint')
  const dispute = supported(55).find(r=>r.status==='check')
  const model = supported(53).find(r=>r.status==='model' && r.amount!=null && r.amount>0n)
  const loss = summary?.status==='fact' && summary.amount!=null && summary.amount<0n
  const pick = tracked && tracked.amount!<0n ? tracked : loss ? summary : dispute ?? tracked ?? model ?? step
  const item = pick.sku ? items.get(pick.sku) : undefined
  const [body, evidence] = pick.detail.split(' Источник: ')
  const refs = [...new Set((evidence?.split('; ') ?? item?.refs ?? []).map(s=>s.trim()).filter(Boolean))]
  const source = refs.length ? ' Источник: '+refs.slice(0,3).join('; ')+(refs.length>3?' …':'') : ''
  let text = body
  if (pick===tracked) text='Отклонение от прежнего темпа: '+rub(pick.amount!,true)+'. Связь с решением не доказана.'
  else if (pick===model) text='Оценка при прежних условиях: '+rub(pick.amount!)+'. Это не полученная прибыль.'
  else if (pick===summary) text='После общих расходов: '+rub(pick.amount!)+'.'
  else if (pick===dispute) text=body.split('\n')[0]+' Это не подтверждение переплаты.'
  return [{ ...scope, sku:pick.sku, title:pick.title, status:pick.status,
    amount:pick.status==='fact' ? pick.amount : null,
    detail:(text.includes(period)?'':period+' · ')+text+source,
    action:pick.action+' '+date }]
}
