import type {Shop82,Econ82} from './economy82'
import type {Group85} from './plan85'
import type {Insight} from './types250'
import {demand87} from './demand87'
import {quality87} from './quality87'
import {score87,full87,revision87,type Saved87} from './score87'
import {basis88,bridge88} from './bridge88'
import {learn88,points88,type Point88} from './learn88'
import {formatDriverMoney as rub,roundDriverDivision} from './money'

export type Draft87=Saved87 & {qty:number;days:number;start:string;stock:number|null;cost:number|null;unit:string;scope?:string;revision?:string;
  basis?:ReturnType<typeof basis88>;raw?:string;history?:Point88[];cap?:number|null}
export type Card87=Insight & {draft87?:Draft87}
export function pinKey87(s:Shop82,target:string){
  if(!s.costScope||!s.id||!s.market||!target)throw Error('scope')
  return 'forecast87:'+JSON.stringify([s.costScope,s.market,s.id,target])
}
export function next87(period:string){
  if(!full87(period))return ''
  const end=period.slice(-10)
  const date=new Date(end+'T00:00:00Z')
  if(!Number.isFinite(+date))return ''
  date.setUTCDate(date.getUTCDate()+1)
  if(date.getUTCDate()!==1)return ''
  const start=date.toISOString().slice(0,10)
  date.setUTCMonth(date.getUTCMonth()+1,0)
  return start+'/'+date.toISOString().slice(0,10)
}
import {write389} from './history389'
export function freeze87(s:Shop82,cards:Card87[],disk:Pick<Storage,'getItem'|'setItem'>){
  const target=next87(s.periods[1])
  if(!target||next87(s.periods[0])!==s.periods[1])throw Error('Нужны два соседних полных месяца.')
  const key=pinKey87(s,target)
  if(disk.getItem(key)!=null)throw Error('locked')
  const saved=cards.flatMap(c=>{
    const p=c.draft87
    if(!p || (p.store!==s.id && c.store!==s.id))return []
    if(c.status!=='model'||c.store!==s.id||p.store!==s.id||c.sku!==p.sku||p.target!==target||
       p.scope!==scope87(s,p.sku)||!p.revision||p.start!==s.periods[1].slice(-10))throw Error('Сверьте магазин, SKU и период прогноза.')
    return [p]
  })
  if(!saved.length||new Set(saved.map(x=>x.sku)).size!==saved.length)throw Error('empty')
  write389(disk,key,JSON.stringify(saved))
  return saved.length
}
const scope87=(s:Shop82,sku:string)=>JSON.stringify([s.costScope,s.market,s.id,sku])
function model(now:Econ82,old:Econ82|undefined,target:string,store:string,scope:string,prior?:Draft87):Card87{
  const {sku}=now
  const source=' Источник: '+[...new Set([...(old?.refs??[]),...now.refs])].join('; ')
  const hold=(action:string):Card87=>({store,sku,title:'Прогноз отложен',amount:null,status:'hold',detail:'Нет сопоставимого расчёта.'+source,action})
  if(!target||!old||next87(old.period)!==now.period)return hold('Нужны два соседних полных месяца одного товара.')
  if(now.pack!==old.pack||now.barcode!==old.barcode)return hold('Проверьте изменение упаковки и штрихкода.')
  const a=quality87(old),b=quality87(now)
  if(typeof b==='string')return hold(b)
  if(typeof a==='string')return hold(a)
  const d=demand87([old,now],target)
  if(typeof d==='string')return hold(d)
  const unit=roundDriverDivision(a.unit+b.unit,2n)
  const base=unit*BigInt(d.base)
  const ends=[a.unit,b.unit,unit].flatMap(x=>[x*BigInt(d.low),x*BigInt(d.high)])
  const low=ends.reduce((x,y)=>x<y?x:y,base)
  const high=ends.reduce((x,y)=>x>y?x:y,base)
  const raw=prior?.raw??prior?.base
  const history=prior&&raw&&/^-?\d{1,32}$/.test(raw)&&typeof score87(prior,store,now)!=='string'
    ?points88(prior.history,old,now,BigInt(raw),scope):[]
  const learned=learn88(history,base,low,high,now.unit,d.base,now.stock)
  const adjusted=base+learned.applied
  const draft87:Draft87={store,sku,target,pack:now.pack,barcode:now.barcode,low:String(low),base:String(adjusted),high:String(high),
    history,scope,revision:revision87(now),cap:learned.cap,raw:String(base),basis:basis88(old,now,d.base,base),
    qty:d.base,stock:now.stock,cost:now.unit,unit:String(unit),days:Number(target.slice(-2)),start:now.period.slice(-10)}
  const gap=[...new Set([...a.gaps,...b.gaps])]
  return {store,sku,draft87,status:'model',title:'При наличии товара · '+d.base+' шт.',amount:adjusted,
    detail:target+' · Вклад до налогов и постоянных расходов.\nОсторожный: '+rub(low)+'. Базовый: '+rub(base)+'. Благоприятный: '+rub(high)+
      '.\nСпрос: '+d.low+'–'+d.high+' шт. Средний вклад двух периодов: '+rub(unit)+' на единицу. '+d.note+
      '\n'+learned.note+(learned.applied?'\nПосле поправки: '+rub(adjusted)+'.':'')+
      (gap.length?'\nНе выделены отдельно: '+gap.join(', ')+'.':'')+source,
    action:unit<=0n?'Не наращивайте закупку до проверки расходов.':now.stock==null?'Уточните остаток. Прогноз не является заказом.':
      'В наличии '+now.stock+' шт. Сверьте сроки и минимальную партию перед заказом.'}
}
export function forecast87(groups:Group85[],disk?:Pick<Storage,'getItem'>){
  const sections:Card87[][]=[[],[],[],[]]
  const seen=new Set<string>()
  for(const {shop:s,before,current,duplicate} of groups){
    const store=s.id,period=s.periods[1]
    if(seen.has(store))continue
    seen.add(store)
    if(duplicate||!store.trim()||groups.filter(g=>g.shop.id===store).length!==1||
       new Set(current.map(r=>r.sku)).size!==current.length||current.some(r=>r.period!==period||!r.sku.trim())){
      for(const rows of sections)rows.push({store,title:'Дубли в отчёте',status:'hold',amount:null,detail:period,action:'Уточните повторные итоги SKU.'})
      continue
    }
    if(!full87(period)||next87(s.periods[0])!==period){
      for(const rows of sections)rows.push({store,title:'Разрыв периодов',status:'hold',amount:null,detail:period,action:'Загрузите два соседних полных месяца.'})
      continue
    }
    const target=next87(period)
    let saved:Draft87[]=[]
    try{
      const parsed=JSON.parse(disk?.getItem(pinKey87(s,period))||'[]')
      if(Array.isArray(parsed)&&parsed.every(x=>x&&x.store===store&&x.target===period&&typeof x.sku==='string'&&
        [x.low,x.base,x.high].every(v=>typeof v==='string'&&/^-?\d{1,32}$/.test(v)))&&new Set(parsed.map(x=>x.sku)).size===parsed.length)saved=parsed
    }catch{}
    const matches=(p:Draft87)=>{
      const old=before.get(p.sku)
      return old && old.sku===p.sku && old.period===s.periods[0] && p.start===old.period.slice(-10) &&
        p.scope===scope87(s,p.sku) && p.revision===revision87(old) && typeof quality87(old)!=='string' &&
        (old.stock==null || p.stock==null || old.stock===p.stock)
    }
    const previous=new Map(saved.filter(matches).map(p=>[p.sku,p]))
    for(const r of current){
      sections[0].push(model(r,before.get(r.sku),target,store,scope87(s,r.sku),previous.get(r.sku)))
      const q=quality87(r)
      sections[1].push({store,sku:r.sku,title:'Расходы и вклад',amount:null,
        status:typeof q==='string'?'hold':q.gaps.length?'check':'fact',
        detail:period+' · '+(typeof q==='string'?q:q.note+' Вклад за единицу: '+rub(q.unit)+'.')+' Источник: '+r.refs.join('; '),
        action:typeof q==='string'?'Проверьте полноту начислений и затрат.':q.gaps.length?'Сверьте статьи: '+q.gaps.join(', ')+'. Не вычитайте удержания повторно.':'Сверьте затраты вне отчёта.'})
    }
    const totals=new Map<string,bigint>()
    const lines=(parts:Map<string,bigint>)=>[...parts].filter(([,v])=>v!==0n).map(([k,v])=>k+': '+rub(v,true)).join('; ')
    const actual=new Map(current.map(r=>[r.sku,r]))
    let n=0,abs=0n,err=0n,inside=0,plan=0n,below=0
    for(const p of saved){
      const r=actual.get(p.sku)
      const v=!previous.has(p.sku)?'Сверьте магазин и исходный месяц: данные изменились или нет сохранённой основы.':
        r?score87(p,store,r):'В новом отчёте нет этого SKU.'
      if(!r||typeof v==='string'){
        sections[3].push({store,sku:p.sku,title:'Не сопоставлено',detail:period,status:'hold',amount:null,action:String(v)})
        continue
      }
      n++;abs+=v.absolute;err+=v.error;plan+=BigInt(p.base);inside+=Number(v.inside)
      if (!v.inside && v.error<0n) below++
      let parts=new Map<string,bigint>()
      try{
        if(p.basis&&p.raw){
          parts=new Map(Object.entries(bridge88(p.basis,r)))
          parts.set('Влияние поправки на отклонение',BigInt(p.raw)-BigInt(p.base))
          if([...parts.values()].reduce((s,x)=>s+x,0n)!==v.error)throw Error('sum')
        }else parts.set('Без разбивки',v.error)
      }catch{parts=new Map([['Без разбивки',v.error]])}
      for(const [k,value] of parts)totals.set(k,(totals.get(k)??0n)+value)
      sections[3].push({store,sku:p.sku,title:v.inside?'В диапазоне':'За пределами диапазона',status:'fact',amount:v.error,
        detail:period+' · '+v.note+'\n'+lines(parts)+' Источник: '+r.refs.join('; '),
        action:v.inside?'Продолжайте наблюдение.':'Сверьте выкупы и расходы на единицу с исходными месяцами.'})
    }
    // Статус отражает полноту сверки, а не надёжность диапазона.
    const outside=n-inside
    const warnings:string[]=[]
    if (n && outside*2>=n) warnings.push('Вне диапазона не менее половины SKU. Не увеличивайте закупку без проверки спроса и затрат.')
    if (n && n<5) warnings.push('Малая выборка: меньше 5 SKU. Сверьте ещё один полный месяц.')
    if (n && err<0n) warnings.push('План по сумме завышен. Проверьте выкупы и расходы на штуку.')
    if (n && err>0n) warnings.push('План по сумме занижен. Проверьте разовые продажи и акции.')
    if (abs>0n && err<abs && err>-abs) warnings.push('Ошибки разных SKU взаимно погашаются.')
    const calibration=n?'\nВне диапазона: '+outside+' из '+n+' (ниже: '+below+', выше: '+(outside-below)+
      '). Среднее отклонение на SKU: '+rub(roundDriverDivision(err,BigInt(n)),true)+'.':''
    sections[2].push({store,status:!n?'hold':n===saved.length?'fact':'check',title:n?'Сверка '+n+' из '+saved.length+' SKU':'Сверка пока недоступна',amount:null,
      detail:period+(n?' · Только сопоставленные позиции.\nПлан: '+rub(plan)+'. Факт: '+rub(plan+err)+'. Факт минус план: '+rub(err,true)+
        '.\nСредняя абсолютная ошибка: '+rub(roundDriverDivision(abs,BigInt(n)))+' на SKU. В диапазоне: '+inside+' из '+n+'.\n'+lines(totals)+calibration:' · Сопоставленных товаров нет.'),
      action:n?[...warnings,'Откройте «Отклонения SKU». Один месяц не доказывает рост точности.'].join(' '):saved.length?'Сверьте цены, упаковку и данные текущего периода.':'Сначала зафиксируйте прогноз на будущий месяц. Загрузите его факт отдельным отчётом.'})
  }
  sections[3].sort((a,b)=>{const abs=(x:bigint|null)=>x==null?-1n:x<0n?-x:x;return Number(abs(b.amount)-abs(a.amount))})
  return sections
}
