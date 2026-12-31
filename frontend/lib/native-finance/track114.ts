import type { Group85 } from './plan85'
import { budget85, type Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import type { Econ82 } from './economy82'
import { candidate85 } from './candidate85'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'

function adjacent(a:string, b:string) {
  try {
    const span = normalize([a,b], [])
    return span.beforeDays === span.afterDays && Date.parse(b.slice(0,10))-Date.parse(a.slice(-10)) === 86400000
  } catch { return false }
}

function volatility(g:Group85, r:Econ82, old:Econ82) {
  const history = (g.shop.native81 ?? []).filter(x => x.sku === r.sku && x.period < old.period)
    .sort((a,b) => a.period.localeCompare(b.period))
  const points = [...history,old,r]
  if (points.length < 3 || points.some((p,i) => !Number.isSafeInteger(p.qty) || p.qty! < 0 ||
      p.pack !== r.pack || p.barcode !== r.barcode || !p.refs.some(s=>s.trim()) ||
      (i > 0 && !adjacent(points[i-1].period,p.period)))) return null
  const values = points.map(p=>BigInt(p.qty!))
  const sum = values.reduce((a,b)=>a+b,0n)
  if (!sum) return null
  const variance = BigInt(values.length)*values.reduce((a,b)=>a+b*b,0n)-sum*sum
  const label = variance*100n <= sum*sum ? 'X' : variance*16n <= sum*sum ? 'Y' : 'Z'
  return {label, count:points.length, refs:history.flatMap(p=>p.refs)}
}

export function track114(groups:Group85[], budget:Budget85|null, terms:ReturnType<typeof read86>):Insight[] {
  const cards:{rank:number; value:bigint; card:Insight}[] = []
  const available = budget ? budget85(budget).available : 0n
  const seen = new Set<string>()
  for (const g of groups) {
    const {shop,current,before} = g
    const store = shop.id
    if (seen.has(store)) continue
    seen.add(store)
    const [a,b] = shop.periods
    const period = shop.periods.join(' → ')
    const base = {store,group:'Роль товара'}
    const valid = (r:Econ82) => r.sku.trim() && !r.reason && Number.isSafeInteger(r.profit) &&
      Number.isSafeInteger(r.qty) && r.qty! > 0 && r.refs.some(s=>s.trim())
    if (!store.trim() || groups.filter(x=>x.shop.id===store).length!==1 || g.duplicate ||
        !b || !current.length || new Set(current.map(r=>r.sku)).size!==current.length ||
        current.some(r=>r.period!==b || !valid(r))) {
      cards.push({rank:0,value:0n,card:{...base,status:'hold',amount:null,title:'ABC не подтверждён',
        detail:period+' · Нет полного уникального набора вкладов SKU.',
        action:'Сверьте дубли, источники, количество и себестоимость всех SKU.'}})
      continue
    }
    const ordered = [...current].sort((x,y)=>y.profit!-x.profit! || x.sku.localeCompare(y.sku))
    const total = ordered.reduce((sum,r)=>sum+BigInt(Math.max(0,r.profit!)),0n)
    const pair = adjacent(a,b) && before.size===current.length && current.every(r=>{
      const old=before.get(r.sku)
      return old && valid(old) && old.sku===r.sku && old.period===a && old.pack===r.pack && old.barcode===r.barcode
    })
    let cumulative=0n, start=0n, last: number|null=null
    for (const r of ordered) {
      const sku=r.sku, profit=BigInt(r.profit!)
      if (last!==r.profit) start=cumulative
      last=r.profit
      const abc=profit<=0n?'вне ABC':start*100n<total*80n?'A':start*100n<total*95n?'B':'C'
      if (profit>0n) cumulative+=profit
      const old=pair ? before.get(sku) : undefined
      const xyz=old ? volatility(g,r,old) : null
      const refs=[...r.refs,...(old?.refs??[]),...(xyz?.refs??[])]
      const detail=[(old?period:b)+' · Вклад '+rub(profit)+'. '+(profit>0n?
        'ABC по положительному вкладу (80/95%).':'Не входит в положительный вклад.'),
        xyz?'XYZ по продажам за '+xyz.count+' периода (границы 10/25%).':'XYZ: нужны минимум три соседних равных периода с продажами.']
      let rank=5, action='Сохраните ассортимент. Перед расширением проверьте оборачиваемость.'
      let status:Insight['status']='fact'
      if (profit<=0n) {
        rank=1
        action=old && old.profit!<=0 ? 'Сократите пополнение. До вывода SKU проверьте цену и расходы за оба периода.' :
          'Приостановите расширение. Сверьте цену и затраты на штуку.'
      } else if (!old) {
        rank=4
        action='Для сравнения сверьте соседние периоды, состав SKU, упаковки и себестоимость.'
      } else if (xyz?.label==='Z' || (r.qty!<old.qty! && r.profit!<old.profit!)) {
        rank=3
        action='Проверьте дни без товара и акции. До сверки сократите размер пробной партии.'
      } else if (abc==='A' && r.qty!>=old.qty! && r.profit!>=old.profit!) {
        const lot=r.unit && r.unit>0 ? candidate85(r,old) : 'Укажите цену закупки.'
        if (typeof lot==='string') action=lot
        else if (!terms[store] || available<lot.cost) action='Перед ростом подтвердите сроки поставки, выплаты и свободный бюджет.'
        else {
          rank=2
          status='model'
          action='Проверьте расширение при снижении спроса на 10%. Сопоставьте срок поставки '+terms[store][0]+' дн. с остатком и общим бюджетом.'
        }
      } else if (abc==='C') action='Оставьте малую партию. Сверьте вклад на рубль до следующей закупки.'
      if (old && r.qty!<old.qty! && r.barcode?.trim() && r.pack && r.pack>0 &&
          r.stock!>0 && old.stock!>0) {
        const peers=current.filter(p=>p.barcode===r.barcode && p.pack===r.pack)
        const peer=peers.find(p=>p.sku!==sku)
        const prior=peer && before.get(peer.sku)
        if (peers.length===2 && peer && prior && peer.stock!>0 && prior.stock!>0 &&
            peer.qty!>prior.qty! && peer.qty!-prior.qty!<=old.qty!-r.qty!) {
          refs.push(...peer.refs,...prior.refs)
          detail.push('Возможен переток: '+sku+' '+old.qty+' → '+r.qty+', '+peer.sku+' '+prior.qty+' → '+peer.qty+
            ' шт. Совпадают штрихкод и упаковка. Причина не установлена.')
          status='check'
          rank=1
          action='Исключите дубль карточек и сравните цены, акции и наличие до изменения ассортимента.'
        }
      }
      cards.push({rank,value:profit<0n?-profit:profit,card:{...base,sku,status,amount:status==='fact'?profit:null,
        title:abc+(xyz?' · '+xyz.label:'')+' · '+sku,
        detail:detail.join(' ')+' Источник: '+[...new Set(refs)].join('; '),action}})
    }
  }
  return cards.sort((a,b)=>a.rank-b.rank || (a.value===b.value?0:a.value>b.value?-1:1)).map(x=>x.card)
}
