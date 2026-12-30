import type { Group85 } from './plan85'
import { budget85, type Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import { priority63 } from './priority63'

const topics = ['Цена', 'Реклама', 'Запас', 'Доставка и возвраты', 'Капитал', 'Ассортимент']
const group = 'С чего начать'
const source = (refs:string[]) => {
  const list = [...new Set(refs.map(s=>s.trim()).filter(Boolean))]
  return list.length ? ' Источник: '+list.join('; ') : ''
}

function comparable(g:Group85) {
  const {shop, current, before} = g
  try { normalize(shop.periods, []) } catch { return false }
  if (!current.length || g.duplicate || before.size !== current.length ||
      new Set(current.map(r=>r.sku)).size !== current.length) return false
  return current.every(r=>{
    const old = before.get(r.sku)
    return old && old.sku === r.sku && r.sku.trim() && old.period === shop.periods[0] &&
      r.period === shop.periods[1] && old.barcode === r.barcode && old.pack === r.pack &&
      [old,r].every(x=>Number.isSafeInteger(x.profit) && !x.reason && x.refs.some(s=>s.trim()))
  })
}

type Task = { rank:number; weight:bigint; card:Insight }
export function track144(groups:Group85[], budget:Budget85|null, terms:ReturnType<typeof read86>, first:Insight[][]):Insight[] {
  const tasks:Task[] = []
  const summaries:Insight[] = []
  const funds = budget && budget85(budget)
  const seen = new Set<string>()
  const indexed = new Map<string, {row:Insight; section:number}[]>()
  first.slice(0,6).forEach((rows,section)=>{
    for (const row of rows) {
      if (!row.action.trim() || !row.title.trim() || !/ Источник: \S/.test(row.detail)) continue
      if (!row.store || !row.sku) continue
      const key = JSON.stringify([row.store,row.sku])
      const list = indexed.get(key) ?? []
      list.push({row,section})
      indexed.set(key,list)
    }
  })
  const cash = priority63((first[4] ?? []).filter(r=>!r.store && !r.sku && r.status==='check' &&
    r.amount!=null && r.amount<0n && / Источник: \S/.test(r.detail)))[0]
  if (groups.length && cash && funds?.shortage && cash.amount===-funds.shortage)
    tasks.push({rank:0,weight:funds.shortage,card:{...cash,group,amount:null}})

  for (const g of groups) {
    const {shop,current,before} = g
    const store=shop.id, span=shop.periods.join(' → ')
    if (seen.has(store)) continue
    seen.add(store)
    const refs=source([...before.values(),...current].flatMap(r=>r.refs))
    if (!store.trim() || groups.filter(x=>x.shop.id===store).length!==1 || !comparable(g)) {
      tasks.push({rank:1,weight:0n,card:{group,store,status:'hold',amount:null,
        title:'Сначала сверьте магазин',detail:span+' · Нет полного сравнения без дублей.'+refs,
        action:'Сверьте состав SKU, периоды, упаковки и себестоимость в обеих выгрузках.'}})
      continue
    }

    let past=0n, now=0n
    for (const r of current) {
      const sku=r.sku, old=before.get(sku)!
      const profit=BigInt(r.profit!), delta=profit-BigInt(old.profit!)
      past+=BigInt(old.profit!)
      now+=profit
      const options = indexed.get(JSON.stringify([store,sku])) ?? []
      const eligible = options.filter(({row,section})=>{
        const dates=row.detail.match(/\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d/g)
        if (dates && !dates.includes(r.period)) return false
        if (row.status==='model' && (section===4 || (section===2 && !row.title.startsWith('Излишек'))))
          return profit>0n && !!funds?.available && !!terms[store]
        return true
      })
      // Expenses, observed contribution and simulated upside are not comparable amounts.
      const tier = ({row,section}:typeof eligible[number]) => {
        if (row.status==='hold') return 6
        if (row.status==='check') return 0
        if (row.status==='fact' && section===1 && row.amount!=null && row.amount<0n) return 1
        if (profit<=0n && section===5) return 2
        if (row.status==='model') return 3
        return 4
      }
      eligible.sort((x,y)=>tier(x)-tier(y))
      const chosen=eligible[0]
      if (!chosen) continue
      const {row,section}=chosen
      const peers=eligible.filter(x=>x.section===section && x.row.title===row.title)
      const conflict=peers.some(({row:x})=>x.amount!==row.amount || x.status!==row.status ||
        x.action!==row.action || x.detail!==row.detail)
      const risk=profit<0n ? -profit : delta<0n ? -delta : 0n
      const rank=conflict ? 1 : profit<0n ? 2 : delta<0n ? 3 : row.status==='check' ? 4 : row.status==='hold' ? 6 : 5
      const scope={store,sku,group,amount:null}
      const card:Insight=conflict ? {...scope,status:'hold',title:'Сверьте варианты · '+sku,
        detail:span+' · У одной задачи разные условия.'+source([...old.refs,...r.refs]),
        action:'Сверьте исходные строки до выбора действия.'} :
        {...scope,status:row.status,title:topics[section]+' · '+row.title,
          detail:(row.detail.includes(r.period)?'':r.period+' · ')+row.detail,
          action:row.action}
      tasks.push({rank,weight:risk,card})
    }
    summaries.push({store,group,status:'fact',title:'Вклад магазина · было и стало',amount:now-past,
      detail:span+' · '+rub(past)+' → '+rub(now)+'. Изменение: '+rub(now-past,true)+
        '. Это не доказанный прирост прибыли от решений.'+refs,
      action:'Сверьте выполненные действия, объём продаж и расходы. Для оценки эффекта нужна контрольная база.'})
  }
  tasks.sort((a,b)=>a.rank-b.rank || (a.weight===b.weight?0:a.weight>b.weight?-1:1))
  return [...tasks.map(t=>t.card),...summaries]
}
