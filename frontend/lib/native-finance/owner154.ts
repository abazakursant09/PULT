import type {Group85} from './plan85'
import type {Insight} from './types250'
import {formatDriverMoney as rub} from './money'
import {owner149} from './owner149'

function choose(g:Group85, sections:Insight[][]):[number,Insight] {
  const store = g.shop.id
  const at = (i:number) => (sections[i] ?? []).filter(r=>r.store===store)
  const pending = at(41).find(r=>r.title.includes('После решения') &&
    (r.status==='check' || r.status==='hold'))
  if (pending) return [41,pending]
  const gap = at(46).find(r=>r.status==='hold' || r.status==='check')
  if (gap) return [46,gap]
  const audit = at(45).find(r=>r.status==='hold' || r.status==='check')
  if (audit?.status==='hold') return [45,audit]
  const summaries = at(42)
  const actual = at(0)
  const keys = new Set(g.current.map(r=>r.sku))
  if (g.duplicate || keys.size!==g.current.length || summaries.length>1 ||
      new Set(actual.map(r=>r.sku)).size!==actual.length)
    return [42,{store,status:'hold',amount:null,title:'Сверьте повторы',
      detail:g.shop.periods[1]+' · Итог неоднозначен.',action:'Оставьте одну строку на SKU и один итог магазина.'}]
  const summary = summaries[0] ?? owner149(g,sections)[0]
  if (summary.status==='hold') return [42,summary]
  const loss = actual.filter(r=>r.sku && keys.has(r.sku) && r.status==='fact' && r.amount!==null && r.amount<0n)
    .sort((a,b)=>a.amount===b.amount ? a.sku!.localeCompare(b.sku!,'ru') : a.amount!<b.amount! ? -1 : 1)[0]
  if (loss) return [42,{...loss,status:'check',title:'Проверьте убыток · '+loss.sku,
    detail:g.shop.periods[1]+' · Вклад SKU '+rub(loss.amount!)+'.'+source(loss.detail),
    action:'Сверьте цену, себестоимость и удержания по этому товару до новой закупки.'}]
  if (summary.amount!==null && summary.amount<0n) return [42,summary]
  if (audit) return [45,audit]
  const action = at(43).find(r=>r.sku && keys.has(r.sku) && r.status!=='hold')
  return action ? [43,action] : [42,summary]
}

function source(detail:string) {
  const i = detail.indexOf(' Источник: ')
  return i<0 ? '' : detail.slice(i)
}

export function route154(g:Group85,sections:Insight[][]):number {
  return choose(g,sections)[0]
}

export function owner154(g:Group85,sections:Insight[][],_disk?:Pick<Storage,'getItem'>):Insight[] {
  const [index,row] = choose(g,sections)
  const amount = row.status==='hold' ? null : row.amount
  const line = row.detail.split(' Источник: ')[0].split('\n')[0]
  const brief = row.status==='model' && amount!==null ? 'Возможный прирост: '+rub(amount)+'. Это сценарий.' :
    index===42 && !row.sku && amount!==null ? 'Вклад до налогов и постоянных расходов: '+rub(amount)+'.' :
    line.length>145 ? line.slice(0,142).replace(/\s+\S*$/,'')+'…' : line
  const period = g.shop.periods[1]
  return [{...row,store:g.shop.id,amount,group:'Разбор',
    detail:(period && !brief.includes(period) ? period+' · ' : '')+brief+source(row.detail)}]
}
