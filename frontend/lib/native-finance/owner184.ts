import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { history179 } from './owner179'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

const abs = (n:bigint) => n < 0n ? -n : n

export function owner184(g:Group85,sections:Insight[][],disk?:Pick<Storage,'getItem'>):Insight[] {
  if (!disk || g.duplicate) return []
  const store = g.shop.id
  const [prior,now] = g.shop.periods
  const current = new Map(g.current.map(r=>[r.sku,r]))
  if (current.size!==g.current.length) return []
  const profits = (sections[0] ?? []).filter(r=>r.store===store && r.sku)
  const out:Insight[] = []
  // history179 проверяет ключ магазина, исходный отпечаток, соседство месяцев и упаковку.
  for (const card of history179(g,disk)) {
    const {sku,amount} = card
    if (!sku || card.store!==store || card.status!=='fact' || amount===null) continue
    const a = g.before.get(sku), b = current.get(sku)
    if (!a || !b || a.period!==prior || b.period!==now || a.profit===null || b.profit===null ||
        !Number.isSafeInteger(a.profit) || !Number.isSafeInteger(b.profit) ||
        !a.qty || !b.qty || a.qty<0 || b.qty<0 || !Number.isSafeInteger(a.qty) || !Number.isSafeInteger(b.qty)) continue
    const matches = profits.filter(r=>r.sku===sku)
    if (profits.length && (matches.length!==1 || matches[0].status!=='fact' ||
        matches[0].amount!==BigInt(b.profit))) continue

    const x = BigInt(a.profit), y = BigInt(b.profit), n = BigInt(a.qty), m = BigInt(b.qty)
    const baseline = round(x*BigInt(now.slice(-2)),BigInt(prior.slice(-2)))
    if (y-baseline!==amount) continue
    // При фактическом объёме, но старом вкладе на штуку. Округляем общий промежуточный итог.
    const scaled = round(x*m,n)
    const volume = scaled-baseline, unit = y-scaled
    const checkQty = 'Сверьте дни наличия, выкупы и возвраты.'
    const checkUnit = 'Сверьте цену, себестоимость и удержания на штуку.'
    const action = abs(volume)===abs(unit) ? checkQty+' '+checkUnit :
      abs(volume)>abs(unit) ? 'Сильнее повлиял объём. '+checkQty : 'Сильнее повлиял вклад на штуку. '+checkUnit
    const refs = [...new Set([...a.refs,...b.refs].map(s=>s.trim()).filter(Boolean))]
    out.push({store,sku,status:'fact',amount,title:'После решения · '+rub(amount,true),
      detail:card.detail.split('\n')[0]+' · '+prior+' → '+now+'. При прежнем темпе: '+rub(baseline)+
        ', факт: '+rub(y)+'. Объём ('+n+' → '+m+' шт.): '+rub(volume,true)+
        '; вклад на штуку ('+rub(round(x,n))+' → '+rub(round(y,m))+'): '+rub(unit,true)+
        '. Связь с действием не доказана. Источник: '+refs.join('; '),action})
  }
  return out.sort((a,b)=>a.amount===b.amount ? 0 : a.amount!<b.amount! ? -1 : 1).slice(0,3)
}
