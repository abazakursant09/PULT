import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { owner169 } from './owner169'
import { owner174 } from './owner174'
import { formatDriverMoney as rub } from './money'

export function pilot229(g:Group85, sections:Insight[][], disk?:Pick<Storage,'getItem'>):Insight[] {
  const store = g.shop.id
  const span = g.shop.periods.join(' → ')
  const source = (refs:string[]) => {
    const list = [...new Set(refs.map(s=>s.trim()).filter(Boolean))]
    return list.length ? ' Источник: '+list.join('; ') : ''
  }
  const scope = {store,group:'Разбор'}
  if (g.duplicate || !store.trim() || !g.current.length ||
      new Set(g.current.map(r=>r.sku)).size !== g.current.length)
    return [{...scope,status:'hold',amount:null,title:'Приоритеты не рассчитаны',
      detail:span+' · Нет однозначного набора SKU.'+source(g.current.flatMap(r=>r.refs)),
      action:'Сверьте магазин и повторы SKU за каждый период.'}]

  const facts = new Map<string,Insight[]>()
  for (const card of sections[0] ?? []) {
    if (card.store !== store || !card.sku) continue
    const list = facts.get(card.sku) ?? []
    list.push(card)
    facts.set(card.sku,list)
  }
  const ranked:Insight[] = []
  let fallback:Insight|undefined
  for (const row of g.current) {
    const {sku} = row
    const old = g.before.get(sku)
    const refs = source([...(old?.refs ?? []),...row.refs])
    const one = {...g,current:[row]}
    const local = [facts.get(sku) ?? []]
    const [finding] = owner169(one,local,disk)
    if (finding.status !== 'model' || finding.amount === null || !old) {
      if (!fallback || (fallback.status==='check' && finding.status==='hold'))
        fallback = {...finding,sku,detail:finding.detail+(finding.status==='hold'?refs:'')}
      continue
    }
    const [plan,stop] = owner174(one,local,disk)
    if (plan.status !== 'model' || !stop) {
      fallback = plan
      continue
    }
    // Rank the like-for-like difference, not the larger cut sometimes needed
    // for break-even. Never extract financial values from the rendered cards.
    const field = (['logistics','commission','ads'] as const).find(k =>
      finding.title === ({logistics:'Логистика',commission:'Комиссия',ads:'Реклама'})[k]+' · '+sku)
    if (!field || row[field] === null || old[field] === null || !row.qty || row.profit === null) {
      fallback = {...scope,sku,status:'hold',amount:null,title:'Нужна сверка статьи',
        detail:span+' · Нет сопоставимой разбивки.'+refs,action:'Проверьте строки расходов по SKU.'}
      continue
    }
    const paid = BigInt(row[field]!), qty = BigInt(row.qty), profit = BigInt(row.profit)
    const baseline = paid - finding.amount
    const ceiling = paid + profit
    const target = (baseline < ceiling ? baseline : ceiling) / qty * qty
    const metric = field==='commission' ? 'доле комиссии в выручке' : 'норме затрат на штуку'
    const first = field==='ads'
      ? 'Сначала сравните выкупы и вклад с сопоставимой контрольной группой без рекламы. Не меняйте другие расходы.'
      : plan.action
    ranked.push({...scope,sku,status:'model',title:finding.title,amount:finding.amount,
      detail:span+' · Расход '+rub(BigInt(old[field]!))+' → '+rub(paid)+'. При прежней '+
        metric+' за текущий объём — '+rub(baseline)+
        '. Разница '+rub(finding.amount)+', не доказанная переплата.'+refs,
      action:first+' При тех же цене и объёме ('+qty+' шт.) стоп, если за сопоставимый период расход выше '+
        rub(target)+' или вклад ниже '+rub(profit+paid-target)+'. При смене условий пересчитайте пороги.'})
  }
  if (!ranked.length) return fallback ? [fallback] : []
  ranked.sort((a,b)=>a.amount===b.amount ? a.sku!.localeCompare(b.sku!,'ru') : a.amount!>b.amount! ? -1 : 1)
  return ranked.map((card,i)=>({...card,title:(i+1)+'. '+card.title}))
}
