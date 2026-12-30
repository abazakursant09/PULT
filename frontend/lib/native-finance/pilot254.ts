import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { pilot249 } from './pilot249'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

const charges = [['commission','Комиссия'],['storage','Хранение'],['other','Прочие расходы'],
  ['logistics','Логистика'],['ads','Реклама']] as const
const clean = (refs:string[]) => [...new Set(refs.map(s=>s.trim()).filter(Boolean))]
const approx = (n:bigint,d:bigint) => round(n,d)===0n ? 'менее 1 коп.' : '≈ '+rub(round(n,d))

export function pilot254(g:Group85,sections:Insight[][],disk?:Pick<Storage,'getItem'>):Insight[] {
  const store=g.shop.id
  const scope={store,group:'Сверка удержаний',amount:null}
  const hold=(action:string):Insight[]=>[{...scope,status:'hold',title:'Нет основания для обращения',
    detail:g.shop.periods[1]+' · Черновик не подготовлен.',action}]
  // Rebuild the priority and document checks, never copy a draft from another shop.
  const [lead,...other]=pilot249(g,sections,disk)
  if (!lead || g.duplicate || new Set(g.current.map(r=>r.sku)).size!==g.current.length)
    return hold('Устраните повторные строки SKU за период.')
  const out:Insight[]=[]
  const draft=(sku:string,detail:string,request:string) => {
    out.push({...scope,sku,status:'check',title:'Черновик обращения · не отправлен',detail,
      action:'Здравствуйте! Магазин '+store+', SKU '+sku+'. '+request+
        ' Если ошибка подтвердится, прошу сообщить сумму и порядок корректировки. Прошу ответить по итогам сверки.'})
  }
  const sku=lead.sku
  if (lead.status==='check' && sku) {
    const a=g.before.get(sku)!, b=g.current.find(r=>r.sku===sku)!
    const old=clean(a.refs), now=clean(b.refs)
    if (!old.length || !now.length || old.some(ref=>now.includes(ref)))
      return hold('Сверьте отдельные строки отчётов за каждый период.')
    const n=BigInt(a.qty!), m=BigInt(b.qty!)
    let best=0n, evidence=''
    for (const [key,label] of charges) {
      const x=a[key], y=b[key]
      if (x==null || y==null || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x<0 || y<0) continue
      const delta=BigInt(y)*n-BigInt(x)*m
      if (delta<=best) continue
      best=delta
      evidence=label+'. '+a.period+': '+rub(BigInt(x))+' / '+n+' шт. ('+old.join('; ')+'). '+
        b.period+': '+rub(BigInt(y))+' / '+m+' шт. ('+now.join('; ')+'). '+
        'Рост на штуку '+approx(delta,n*m)+'. На текущем объёме разница с прежним средним расходом '+approx(delta,n)+'.'
    }
    if (best>0n) draft(sku,'Расчётная разница не доказывает переплату. Возврат не подтверждён. Источник: '+
      [...old,...now].join('; '),evidence+' Прошу пояснить расчёт, указать тарифы, состав услуг и сторно.')
  }
  const repeat=other.find(c=>c.store===store && c.title==='Возможный повтор списания')
  if (repeat?.sku) draft(repeat.sku,repeat.detail,
    'Прошу сверить совпавшие списания. '+repeat.detail+'. Укажите ID операций, основания и связанные сторно.')
  return out.length ? out : hold(lead.status==='hold'?lead.action:'Нет подтверждённого роста на штуку или отдельных спорных строк.')
}
