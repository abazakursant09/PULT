import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { next87, pinKey87, type Card87 } from './forecast87'
import { score87, type Saved87 } from './score87'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

export function owner194(g:Group85,sections:Insight[][],disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current} = g
  const store=shop.id, period=shop.periods[1], target=next87(period)
  const local = (i:number):Card87[] => (sections[i]??[]).filter(c=>c.store===store)
  const drafts=local(26), summary=local(28), errors=local(29)
  const actual=new Map(current.map(r=>[r.sku,r]))
  const ready=drafts.filter(c=>c.status==='model' && c.draft87 && c.draft87.store===store &&
    c.draft87.sku===c.sku && c.draft87.target===target && actual.has(c.sku!))
  const next=target?' Черновики на '+target+': '+ready.length+' из '+current.length+' SKU.':''
  const hold=(why:string,action:string):Insight[]=>[{store,status:'hold',amount:null,
    title:'Точность прогноза не оценена',detail:period+' · '+why+next,action}]
  if (g.duplicate || actual.size!==current.length || summary.length!==1 ||
      [drafts,errors].some(rows=>new Set(rows.map(c=>c.sku)).size!==rows.length) ||
      current.some(r=>r.period!==period) || !summary[0].detail.startsWith(period))
    return hold('Нет однозначной сверки.','Проверьте период, повторы SKU и сводку прогноза.')
  let saved:Map<string,Saved87>|undefined
  if (disk && shop.costScope) {
    try {
      const data:Saved87[]=JSON.parse(disk.getItem(pinKey87(shop,period))??'[]')
      if (!Array.isArray(data) || data.some(p=>p.store!==store || p.target!==period || !p.sku ||
          ![p.low,p.base,p.high].every(s=>typeof s==='string' && /^-?\d{1,32}$/.test(s)))) throw Error()
      saved=new Map(data.map(p=>[p.sku,p]))
      if (saved.size!==data.length || saved.size!==errors.length || errors.some(c=>!saved!.has(c.sku!))) throw Error()
    } catch { return hold('Снимок не сверяется с отчётом.','Проверьте сохранённый прогноз и период загрузки.') }
  }
  if (!errors.length) return summary[0].status==='hold'
    ? hold('Нет зафиксированного прогноза для сравнения.',ready.length?
      'Зафиксируйте черновик до загрузки факта.':'Сверьте два полных месяца продаж и себестоимость.')
    : hold('Нет строк отклонений.','Проверьте состав сохранённого прогноза.')

  const refs=new Set<string>()
  let count=0, outside=0, sum=0n, absolute=0n, worst=-1n, sku=''
  for (const c of errors) {
    if (c.status==='hold') continue
    const r=actual.get(c.sku!)
    if (!r || r.reason || !Number.isSafeInteger(r.profit) || !r.refs.some(s=>s.trim()) ||
        c.status!=='fact' || typeof c.amount!=='bigint' || !c.detail.startsWith(period) ||
        !['В диапазоне','За пределами диапазона'].includes(c.title))
      return hold('Не подтверждены отклонения.','Сверьте факт и источники по SKU.')
    const miss=c.title==='За пределами диапазона'
    if (saved) {
      const v=score87(saved.get(r.sku)!,store,r)
      if (typeof v==='string'||v.error!==c.amount||v.inside===miss)
        return hold('Отклонение не совпадает со снимком.','Сверьте товар и сохранённые границы.')
    }
    count++
    const abs=c.amount<0n?-c.amount:c.amount
    sum+=c.amount
    absolute+=abs
    r.refs.forEach(s=>{if(s.trim()) refs.add(s.trim())})
    if (miss) {
      outside++
      if (abs>worst) { worst=abs; sku=r.sku }
    }
  }
  if (!count) return hold('Прогноз есть, но нет сопоставимого факта.',errors[0].action)
  if (summary[0].status!==(count===errors.length?'fact':'check'))
    return hold('Охват не совпадает со сводкой.','Сверьте пропущенные SKU.')
  const n=BigInt(count)
  return [{store,status:outside || count<errors.length || count===1?'check':'fact',amount:null,
    title:outside?'Прогноз вышел за границы':'Сверка прогноза вклада',
    detail:period+' · Сопоставлено '+count+' из '+errors.length+' SKU. За диапазоном: '+outside+
      '. На SKU за месяц: среднее отклонение (факт − план) '+rub(round(sum,n),true)+
      ', средняя абсолютная ошибка '+rub(round(absolute,n))+'. Один месяц не доказывает устойчивого смещения.'+
      next+' Источник: '+[...refs].join('; '),
    action:outside?'Сначала сверьте выкупы и расходы по SKU '+sku+'. Не переносите ошибку на весь ассортимент.':
      count<errors.length?'Сверьте упаковку и факт по пропущенным SKU.':'Сравните ещё один месяц до изменения плана.'}]
}
