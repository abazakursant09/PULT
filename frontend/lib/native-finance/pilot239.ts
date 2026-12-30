import type { Shop82 } from './economy82'
import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { compute82 } from './profit82'
import { parse85 } from './budget85'
import { fingerprint469 } from './expenses469'
import { formatDriverMoney as rub } from './money'

export function key239(s:Shop82):string {
  const scope = [s.costScope,s.market,s.id,s.periods[1]]
  if (!scope.every(v=>typeof v==='string' && v.trim())) throw Error('Не определён магазин или период.')
  return 'owner239:'+JSON.stringify(scope)
}

export function pilot239(g:Group85,sections:Insight[][],disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current} = g
  const store = shop.id, period = shop.periods[1]
  const scope = {store,group:'Разбор',title:'Прибыль собственника'}
  const refs = [...new Set(current.flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
  const source = refs.length ? ' Источник: '+refs.join('; ') : ''
  const hold = (action:string,detail='Итог магазина не подтверждён.'):Insight[] =>
    [{...scope,status:'hold',amount:null,detail:(period || 'Нет периода')+' · '+detail+source,action}]
  const local = (i:number) => (sections[i] ?? []).filter(r=>r.store===store)
  const cards = local(0), totals = local(5)
  const bySku = new Map(cards.map(c=>[c.sku,c]))
  const raw = shop.native81?.filter(r=>r.period===period)
  const originals = new Map(raw?.map(r=>[r.sku,r]))
  if (!current.length || !period || g.duplicate || shop.partial ||
      new Set(current.map(r=>r.sku)).size!==current.length || cards.length!==current.length ||
      bySku.size!==cards.length || (raw && (raw.length!==current.length || originals.size!==raw.length)))
    return hold('Сверьте полноту выгрузки и повторы SKU за период.')

  let contribution = 0n
  for (const r of current) {
    const card = bySku.get(r.sku), original = originals.get(r.sku)
    if (r.period!==period || (raw && (!original || original.net!==r.net || original.qty!==r.qty ||
        original.barcode!==r.barcode || original.pack!==r.pack)))
      return hold('Сверьте исходную строку XLSX и период по SKU '+r.sku+'.')
    const checked = compute82(r)
    if (checked.profit===null) return hold(r.sku+': '+checked.reason)
    if (!Number.isSafeInteger(r.qty) || !r.qty || r.qty<0 || !r.unit || r.unit<0 ||
        !Number.isSafeInteger(r.unit) || BigInt(r.unit)*BigInt(r.qty)!==BigInt(r.cogs!))
      return hold('Сверьте количество и себестоимость за штуку по SKU '+r.sku+'.')
    if (r.profit!==checked.profit || card?.status!=='fact' || card.amount!==BigInt(checked.profit))
      return hold('Сверьте вклад по SKU '+r.sku+' с начислениями и расходами продавца.')
    contribution += card.amount
  }
  if (totals.length!==1 || totals[0].status!=='fact' || totals[0].amount!==contribution)
    return hold('Сумма вкладов SKU не сверена с итогом ассортимента. Проверьте состав товаров.')

  const basis = 'Вклад '+current.length+' SKU после себестоимости и расходов по товарам: '+rub(contribution)+'.'
  const prompt = 'Укажите налог, постоянные и прочие расходы магазина за период без уже учтённых сумм. Если расходов нет, введите 0.'
  let input:unknown
  try {
    input = JSON.parse(disk?.getItem(key239(shop)) ?? 'null')
  } catch {
    return hold('Проверьте доступ к сохранённым расходам магазина. '+prompt,basis)
  }
  if (!Array.isArray(input) || (input.length!==3 && input.length!==4)) return hold(prompt,basis)
  if (input.length===3 || input[3]!==fingerprint469(shop))
    return hold('Сверьте прежние суммы с текущей выгрузкой и подтвердите расходы повторно. До подтверждения прибыль не рассчитана.',basis)
  const [tax,fixed,other] = input.slice(0,3).map(v=>typeof v==='string' ? parse85(v) : null)
  if (tax===null || fixed===null || other===null) return hold(prompt,basis)
  const amount = contribution-tax-fixed-other
  return [{...scope,status:'fact',amount,
    detail:period+' · '+basis+' По вводу владельца: налог '+rub(tax)+', постоянные '+rub(fixed)+
      ', прочие '+rub(other)+'. Итог: '+rub(amount)+'.'+source,
    action:amount<0n ? 'Проверьте расходы и убыточные товары до новой закупки.' :
      'Сверьте общие расходы с документами. Прибыль не равна свободным деньгам.'}]
}
