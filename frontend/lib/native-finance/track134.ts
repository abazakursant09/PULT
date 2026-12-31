import type { Group85 } from './plan85'
import type { Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import { charges461 } from './charges461'
import { claims } from './claims238'
import { normalize } from './normalize237'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

type Loss = {case?:string;sku?:string;status:string;label:string;reason:string;refs:string[];
  loss?:number;paid?:number;outstanding?:number;period?:string}
type Evidence = {losses218?:{items:Loss[];error?:string;omitted?:number};
  returns219?:{items:{ref?:string;refs?:string[]}[]}; receipts216?:{refs?:string[]}[]}
const valid = (n:unknown):n is number => typeof n==='number' && Number.isSafeInteger(n) && n>=0
const clean = (refs:string[]) => [...new Set(refs.map(s=>s.trim()).filter(Boolean))]
const source = (refs:string[]) => refs.length ? ' Источник: '+refs.join('; ') : ''
const fields = [['commission','Комиссия'],['storage','Хранение'],['other','Прочие расходы'],
  ['logistics','Логистика'],['ads','Реклама']] as const

export function track134(groups:Group85[],_budget:Budget85|null,_terms:ReturnType<typeof read86>,first:Insight[][]):Insight[] {
  const cards:Insight[] = []
  const seen = new Set<string>()
  const prior = first.flat()
  for (const {shop,current,before,duplicate} of groups) {
    const store = shop.id, [old,period] = shop.periods
    if (seen.has(store)) continue
    seen.add(store)
    const scope = {store,group:'Списания и компенсации'}
    const hold = (title:string,action:string,sku?:string,refs:string[]=[]) =>
      cards.push({...scope,sku,title,action,status:'hold',amount:null,detail:(period || 'Период не указан')+source(refs)})
    if (!store.trim() || !period || duplicate || groups.filter(g=>g.shop.id===store).length!==1 ||
        current.some(r=>!r.sku.trim() || r.period!==period) || new Set(current.map(r=>r.sku)).size!==current.length) {
      hold('Сверка приостановлена','Проверьте магазин, период и повторы SKU.')
      continue
    }
    let comparable = true
    try { normalize([old,period],[]) } catch { comparable = false }
    let compared = 0
    for (const r of current) {
      const a = before.get(r.sku)
      if (!comparable || !a || a.period!==old || a.sku!==r.sku || a.pack!==r.pack || a.barcode!==r.barcode ||
          !valid(a.qty) || !a.qty || !valid(r.qty) || !r.qty || !clean(a.refs).length || !clean(r.refs).length) continue
      const n = BigInt(a.qty), m = BigInt(r.qty)
      let best = 0n, detail = ''
      for (const [key,label] of fields) {
        const x = a[key], y = r[key]
        if (!valid(x) || !valid(y)) continue
        compared++
        const diff = BigInt(y)*n-BigInt(x)*m
        if (diff<=best) continue
        best = diff
        detail = label+': '+rub(BigInt(x))+' / '+n+' шт. → '+rub(BigInt(y))+' / '+m+
          ' шт. Рост на штуку ≈ '+rub(round(diff,n*m))+'.'
      }
      if (!detail) continue
      const refs = clean([...a.refs,...r.refs])
      cards.push({...scope,sku:r.sku,title:'Рост расходов на штуку',status:'check',amount:null,
        detail:old+' → '+period+'. '+detail+' Это не доказательство переплаты.'+source(refs),
        action:'Черновик, не отправлен: «Прошу пояснить расчёт по SKU '+r.sku+' за '+old+' и '+period+
          '. '+detail+' Уточните ставки и корректировки. Основание: '+refs.join('; ')+'». '})
    }
    if (!compared) hold('Нет сопоставимых расходов','Сверьте два периода, упаковку, количество продаж и начисления по SKU.')

    const checks = charges461({shops:[shop],entries:[],snapshot:null,goal:null})
    for (const c of checks) {
      if (!c.referenceCents || !c.sku) continue
      const refs = clean(c.detail.match(/\d{4}-\d{2}, строка \d+/g) ?? [])
      if (refs.length<2) continue
      cards.push({...scope,sku:c.sku,status:'check',amount:null,title:'Возможный повтор списания',
        detail:c.detail+' Совпадение не доказывает двойное списание.'+source(refs),
        action:'Черновик, не отправлен: «Прошу сверить ID операций и сторно по SKU '+c.sku+
          ': '+refs.join('; ')+'. В каждой строке '+rub(c.referenceCents)+'. Подтвердите отдельные основания». '})
    }
    if (!checks.some(c=>c.referenceCents))
      hold('Повтор списания не установлен','Для сверки нужны отдельные строки с ID операций, услугой, суммой и сторно. Итогов SKU недостаточно.')

    const data = shop as typeof shop & Evidence
    const report = data.losses218, items = report?.items ?? []
    if (!items.length || report?.error || report?.omitted) {
      hold('Нет полного реестра недостач','Свяжите номер случая, акт недостачи, выплаты и сторно.')
      continue
    }
    const counts = new Map<string,number>()
    const mark = (id:string) => counts.set(id,(counts.get(id) ?? 0)+1)
    for (const x of items) {
      mark('id:'+x.case?.trim())
      clean(x.refs ?? []).forEach(s=>mark('ref:'+s))
    }
    for (const x of [...(data.receipts216 ?? []),...(data.returns219?.items ?? [])])
      clean([...(x.refs ?? []),...('ref' in x && typeof x.ref==='string'?[x.ref]:[])]).forEach(s=>mark('ref:'+s))
    const evidence = {...shop,losses218:{items:items.map(x=>({...x,refs:clean(x.refs ?? [])}))}}
    const verified = new Set(claims(evidence,[]).filter(f=>f.level==='confirmed').map(f=>f.ref))
    for (const x of items) {
      const id = x.case?.trim(), sku = x.sku?.trim() || undefined, refs = clean(x.refs ?? []).sort()
      const {loss,paid,outstanding} = x
      if (!id || counts.get('id:'+id)!==1 || !refs.length || refs.some(s=>counts.get('ref:'+s)!==1) ||
          !valid(loss) || !valid(paid) || !valid(outstanding) || loss-paid!==outstanding ||
          !(x.status==='closed' && outstanding===0 || x.status==='open' && outstanding>0 && verified.has(refs.join(' · ')))) {
        hold('Недостача не сверена','Проверьте уникальность случая, акт, выплаты и остаток после сторно.',sku,refs)
        continue
      }
      const when = x.period || 'Период сверки: '+period+' (дата случая не указана)'
      const detail = when+' · Случай '+id+'. Ущерб '+rub(BigInt(loss))+', возмещено '+rub(BigInt(paid))+
        ', остаток '+rub(BigInt(outstanding))+'.'
      const repeated = prior.some(r=>r.store===store && r.amount!=null && refs.some(ref=>r.detail.includes(ref)))
      cards.push({...scope,sku,title:outstanding?'Недостача · проверить остаток':'Компенсация закрыта',
        status:'fact',amount:outstanding && !repeated ? BigInt(outstanding) : null,detail:detail+source(refs),
        action:outstanding ? 'Черновик, не отправлен: «Прошу сверить компенсацию'+(sku?' по SKU '+sku:'')+
          '. '+detail+' Основание: '+refs.join('; ')+'. Уточните статус и срок выплаты». ' :
          'Сохраните акт и подтверждение выплаты. Повторное обращение не требуется.'})
    }
  }
  const priority = (r:Insight) => r.amount!==null ? 0 : r.status==='check' ? 1 : r.status==='fact' ? 2 : 3
  return cards.sort((a,b)=>priority(a)-priority(b) ||
    (a.amount===b.amount ? 0 : (a.amount??0n)>(b.amount??0n) ? -1 : 1))
}
