import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { follow148, type Choice148 } from './follow148'
import { next87 } from './forecast87'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

type Mark = NonNullable<Choice148['mark148']>
type Disk = Pick<Storage,'getItem'>
const text = (s:unknown):s is string => typeof s==='string' && !!s.trim()

function month(date:Date, offset:number) {
  const d = new Date(+date)
  d.setUTCMonth(d.getUTCMonth()-offset,1)
  const start = d.toISOString().slice(0,10)
  d.setUTCMonth(d.getUTCMonth()+1,0)
  return start+'/'+d.toISOString().slice(0,10)
}

export function history179(g:Group85,disk?:Disk):Insight[] {
  const {shop:s,current,before} = g
  const [prior,now] = s.periods
  const out:Insight[] = []
  const hold = (detail:string,action:string,sku?:string) => out.push({store:s.id,sku,
    title:'История решений · нужна сверка',status:'hold',amount:null,detail,action})
  const date = new Date(now?.slice(0,10)+'T00:00:00Z')
  if (!disk || ![s.costScope,s.id,s.market].every(text) || !Number.isFinite(+date) ||
      !/^\d{4}-\d{2}-01\//.test(now) || month(date,0)!==now) {
    hold(now || 'Нет периода','Проверьте доступ к истории магазина и выберите полный календарный месяц.')
    return out
  }
  const latest = new Map(current.map(r=>[r.sku,r]))
  const blocked = g.duplicate || latest.size!==current.length
  for (let i=0;i<6;i++) {
    const period = month(date,i), target = next87(period)
    const key = 'choice148:'+JSON.stringify([s.costScope,s.market,s.id,period])
    try {
      const raw = disk.getItem(key)
      if (raw===null) continue
      const marks:Mark[] = JSON.parse(raw)
      if (!Array.isArray(marks) || marks.some(m=>!m || !text(m.sku) || m.sku!==m.sku.trim()) ||
          new Set(marks.map(m=>m.sku)).size!==marks.length) throw Error('duplicate')
      for (const m of marks) {
        let basis:unknown
        try { basis = JSON.parse(m.basis) } catch { basis = null }
        if (m.period!==period || !text(m.title) || !text(m.action) || !Array.isArray(basis) ||
            basis.length!==14 || basis[0]!==m.sku || basis[1]!==period || !Number.isSafeInteger(basis[7])) {
          hold(period,'Проверьте SKU, дату и сохранённую основу решения.',m.sku)
          continue
        }
        const sku = m.sku, y = latest.get(sku), x = before.get(sku)
        const original = period+' · '+m.title+' · '+m.action+' Вклад при отметке: '+rub(BigInt(basis[7]))+'.'
        const row = i===0 ? y : period===prior ? x : undefined
        const refs = [...new Set(row?.period===period && row.sku===sku ? row.refs.filter(text) : [])]
        const need = 'Сверьте исходный отчёт '+period+' и следующий '+target+' по тому же SKU и упаковке.'
        if (blocked || !row || !refs.length || row.reason || row.profit==null) {
          hold(original,blocked ? 'Устраните повторы SKU в отчётах.' : need,sku)
          continue
        }
        // Получаем отпечаток штатным алгоритмом, не меняя карточки владельца.
        const probe:Choice148 = {store:s.id,sku,title:m.title,action:m.action,status:'check',amount:null,detail:''}
        follow148([{...g,shop:{...s,periods:[prior,period]},current:[row]}],[[probe]])
        if (probe.mark148?.basis!==m.basis) {
          hold(original,'Исходный расчёт изменился. '+need,sku)
          continue
        }
        if (!i) {
          out.push({store:s.id,sku,status:'check',title:'Ожидает сверки',amount:null,
            detail:original+' Источник: '+refs.join('; '),action:'После закрытия месяца загрузите отчёт за '+target+'.'})
          continue
        }
        if (target!==now || !y || y.period!==now || !Number.isSafeInteger(y.profit) || !y.refs.some(text)) {
          hold(original+' Источник: '+refs.join('; '),need,sku)
          continue
        }
        const [result] = follow148([g],[],{getItem:k=>k===key ? JSON.stringify([m]) : null})
        if (result?.status==='fact' && y.profit!=null) {
          const baseline = round(BigInt(row.profit)*BigInt(now.slice(-2)),BigInt(period.slice(-2)))
          out.push({...result,amount:BigInt(y.profit)-baseline})
        } else hold(original+' Источник: '+refs.join('; '),need,sku)
      }
    } catch {
      hold(period,'Проверьте доступ к локальной истории и повторы отметок за месяц.')
    }
  }
  return out
}

export function owner179(g:Group85,sections:Insight[][],disk?:Disk):Insight[] {
  const history = history179(g,disk)
  const local = (sections[0] ?? []).filter(c=>c.store===g.shop.id && c.sku && c.status==='fact')
  if (!history.length) return [{store:g.shop.id,title:'Нет отметок за шесть месяцев',status:'hold',amount:null,
    detail:g.shop.periods[1]+' · В локальной истории решений нет.',
    action:local.length ? 'Отметьте выбранное действие по SKU для сверки в следующем месяце.' :
      'Сначала подтвердите вклад по SKU за текущий месяц.'}]
  const rank = {fact:0,check:1,hold:2,model:3}
  return history.sort((a,b)=>rank[a.status]-rank[b.status] ||
    (a.amount===b.amount ? 0 : (a.amount??0n)<(b.amount??0n) ? -1 : 1)).slice(0,3)
}
