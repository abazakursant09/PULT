import { queue62 } from './queue62'
import type { Insight } from './types250'

// Identity before CSV escaping. Keep scope, sources, action and exact kopecks.
export function distinct334(rows: Insight[]): Insight[] {
  const seen = new Set<string>()
  return rows.filter(r => {
    const id = JSON.stringify([r.group,r.store,r.sku,r.status,r.title,r.amount?.toString(),r.detail,r.action])
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export function links334(sections: {name:string;rows:Insight[]}[]): Insight[] {
  const [queue,...sources] = sections
  if (!queue) return []
  const key = (r:Insight) => JSON.stringify([r.store,r.sku,r.title,r.status,r.amount?.toString(),r.detail])
  const actions = new Map<string,string|null>()
  for (const r of queue.rows) {
    const id = key(r)
    if (!actions.has(id)) actions.set(id,r.action)
    else if (actions.get(id)!==r.action) actions.set(id,null)
  }
  const rows:Insight[] = []
  const original = new Map<string,string>()
  for (const section of sources) for (const r of section.rows) {
    const id = key(r)
    if (original.has(id) && original.get(id)!==r.action) actions.set(id,null)
    original.set(id,r.action)
  }
  const titles = new Set<string>()
  const identity = (r:Insight) => JSON.stringify([r.store,r.sku,r.title])
  for (const section of sources) for (const r of distinct334(section.rows)) {
    titles.add(identity(r))
    rows.push({...r,group:'Деньги продавца',title:section.name+' · '+r.title,
      amount:section.name==='План на 30 дней'?null:r.amount,
      action:actions.get(key(r)) || r.action})
  }
  for (const r of queue.rows) if (!r.sku && r.status==='check' && !titles.has(identity(r)))
    rows.push({...r,group:'Деньги продавца',title:'Проверить изменение · '+r.title})

  // Rank only complete checks. A priority queue is not a filter for the export:
  // retain every alternative and keep holds and scenarios in their own slots.
  const unique = distinct334(rows)
  const eligible = unique.filter(r=>r.status==='check' && r.store?.trim() && r.sku?.trim() &&
    r.title.trim() && r.detail.trim() && r.action.trim() && typeof r.amount==='bigint')
  const ranked = queue62(eligible)
  const priority = new Set(ranked)
  const ordered = [...ranked,...eligible.filter(r=>!priority.has(r))]
  const slots = new Set(eligible)
  let index=0
  return unique.map(r=>slots.has(r)?ordered[index++]:r)
}
