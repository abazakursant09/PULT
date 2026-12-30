import { formatDriverMoney as rub } from './money'
import type { Row81 } from './native81'
import type { Insight } from './types250'

const parts = [
  ['sales','Продажи',1n],
  ['ads','Реклама',-1n],
  ['logistics','Логистика',-1n],
  ['refunds','Возвраты',-1n],
] as const

export function effects81(rows:Row81[], store:string):Insight[] {
  const groups = new Map<string,Row81[]>()
  for (const row of rows) {
    const group = groups.get(row.sku)
    if (group) group.push(row)
    else groups.set(row.sku,[row])
  }
  return Array.from(groups, ([sku,items]):Insight => {
    items.sort((a,b) => b.period.localeCompare(a.period))
    const [now,prior] = items
    const scope = {store,sku,group:'Разбор',title:'Изменение чистых начислений'}
    const refs = [...new Set([...(prior?.refs ?? []),...now.refs].map(s=>s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const periods = (prior ? prior.period+' → ' : '') + now.period + '. '
    const hold = (action:string):Insight => ({...scope,status:'hold',amount:null,
      detail:periods+'Изменение начислений не рассчитано.'+source,action})
    if (!prior) return hold('Добавьте отчёт за предыдущий период по этому SKU.')
    if ((prior.barcode && now.barcode && prior.barcode!==now.barcode)||
        (prior.pack!=null && now.pack!=null && prior.pack!==now.pack))
      return hold('У товара изменились штрихкод или упаковка. Сверьте карточки до сравнения.')
    if (prior.period.slice(-10) >= now.period.slice(0,10))
      return hold('Сверьте даты: для сравнения нужны непересекающиеся периоды.')
    if (prior.net === null || now.net === null)
      return hold('Сверьте итог начислений по SKU за оба периода.')

    const amount = BigInt(now.net)-BigInt(prior.net)
    let rest = amount
    let negative = 0n
    let priority = ''
    const changes:string[] = []
    const missing:string[] = []
    for (const [key,label,sign] of parts) {
      const a = prior[key], b = now[key]
      if (a === null || b === null) {
        const known = a!=null ? [prior.period,rub(BigInt(a))] : b!=null ? [now.period,rub(BigInt(b))] : null
        missing.push(known ? label+' (за '+known[0]+' есть '+known[1]+', за другой период нет суммы)' : label)
        continue
      }
      const change = sign*(BigInt(b)-BigInt(a))
      if(change<negative){
        negative=change
        priority={
          sales:'Сначала сравните число выкупов и среднюю цену продажи.',
          ads:'Сначала сравните расходы на продвижение с выкупами по кампаниям.',
          logistics:'Сначала сравните число доставок и стоимость одной операции.',
          refunds:'Сначала сверьте возвраты с исходными продажами.'
        }[key]+' '+label+': '+rub(BigInt(a))+' → '+rub(BigInt(b))+'. '
      }
      rest -= change
      changes.push(label+': '+rub(change,true))
    }
    changes.push((missing.length ? 'Неразделённый остаток с недостающими статьями' : 'Прочие изменения')+
      ': '+rub(rest,true))
    return {...scope,status:missing.length ? 'check' : 'fact',amount,
      detail:periods+'Начисления: '+rub(BigInt(prior.net))+' → '+rub(BigInt(now.net))+
        '. Изменение: '+rub(amount,true)+'. '+changes.join('; ')+
        '. Это итог по охвату отчётов, не прибыль и не доказательство причины.'+source,
      action:(rest<negative?'Сначала раскройте строки XLSX и сверьте неразобранную разницу '+rub(rest)+'. ':priority)+
        (missing.length ? 'Сверьте за оба периода: '+missing.join(', ')+'.'
        : 'Расходы уже учтены в начислениях.')}
  })
}
