import {analyze} from './analysis'
import {finance,explain,splitGap} from './money'
import {mix} from './mix'
import {burden} from './A'
import {cause,recovery} from './B'
import {shareAdj,shortlist} from './C'
import {portfolio} from './model316'
import {category,trend,dependence} from './trend'
import {scenarios} from './sim'
import {lane,checkNext,nextStep} from './jobs'
const money=n=>(n===0?0:n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/^-/,'−')+' ₽'
export function inspect(docs,assignments={},onQueue=undefined){
  const d=analyze(docs),[a,b]=d.periods
  const manual=new Map()
  for(const [id,title] of Object.entries(assignments)){
    if(!title.trim())continue
    const key='manual:'+title.trim()
    manual.set(key,[...(manual.get(key)||[]),id])
  }
  if(manual.size){
    const picked=new Set([...manual.values()].flat())
    const initial=portfolio(d)
    for(const g of initial.active)manual.set(g.key,g.members.filter(t=>!picked.has(t.s)).map(t=>t.s))
    d.custom316=[...manual.keys()].filter(k=>k.startsWith('manual:'))
    d.names316=Object.fromEntries(d.custom316.map(k=>[k,k.slice(7)]))
    d.decisions=Object.fromEntries(manual)
  }
  const flow=finance(d),groups=portfolio(d),bridge=mix(d),sim=scenarios(d)
  const sections=[],jobs=[]
  const first=d.shop.groups[0].items.find(t=>t.delta<0)
  const family=groups.active.find(g=>g.members.some(t=>t.s===first?.sku))
  if(first&&!family?.conflict)jobs.push({id:first.sku,page:3,name:first.sku,value:first.delta,weight:family?.up?0.35:0.9})
  for(const t of d.growth.rows.filter(r=>r.change<0).sort((x,y)=>x.change-y.change)){
    jobs.push({id:t.sku,page:3,name:t.sku+' · больше продаж, меньше начислений',value:t.change,weight:1})
  }
  const add=(name,lines)=>{if(lines.length)sections.push({name,lines})}
  add('Сверка начислений',flow.map((v,i)=>d.periods[i].month+' · расходы по товарам '+money(v.linked)+' · общие '+money(v.shared)+' · возвраты '+money(v.refund)+' · пересчёт '+money(d.periods[i].adj)))
  const adj=shareAdj(d)
  if(adj!==null)add('Влияние пересчёта услуг',['Доля прироста начислений за счёт пересчёта: '+adj.toFixed(2)+' %. Не включайте разовый пересчёт в прогноз.'])
  add('Что изменило реализацию',bridge.sales.map((v,i)=>['Количество','Цена сопоставимых SKU','Структура продаж','Новые товары','Выбывшие товары'][i]+' · '+money(v)))
  add('Нагрузка на продажи',burden(d).map(t=>t.name+' · '+t.flag+' · '+explain(t,a,b)+(t.gap===null?'':' · к прежней доле '+money(t.gap))+' · '+nextStep(t.name)))
  add('Зависимость от лидеров',dependence(d).map(t=>'Топ-'+t.n+' · '+t.now.toFixed(2)+' % реализации. Снижение на 10 % затронет '+money(t.exposure)+' реализации.'))
  add('Динамика и восстановление',d.sku.map(t=>{
    const goal=recovery(t),delta=t.p[1].net-t.p[0].net
    const driver=cause(t).find(([,v])=>v<0)
    return t.s+' · '+category(t,d.days)+' · '+trend([t],d.days).signal+' · ABC/XYZ '+t.abc+'/'+t.xyz+
      (driver?' · '+driver[0]+' '+money(driver[1]):'')+(goal&&goal.extra?' · для прежних начислений при текущей сумме на штуку ещё '+goal.extra+' шт.':'')
  }))
  add('Недобор при текущем количестве',sim.possible.map(v=>v.t.s+' · '+money(v.delta)+' · '+splitGap(v).filter(p=>p.delta).map(p=>p.name+' '+money(p.delta)).join(' / ')))
  add('Товарные группы · гипотезы',groups.active.map(g=>{
    if(g.delta&&(g.conflict||g.expanding))jobs.push({id:g.key,page:6,name:g.label,value:g.delta,weight:g.expanding?(g.unitDown?0.25:0.45):1})
    const loss=g.members.filter(t=>t.p[1].q&&t.p[1].net<0)
    if(loss.length>1)jobs.push({id:g.key,page:6,name:g.label+' · несколько отрицательных SKU',value:loss.reduce((s,t)=>s+t.p[1].net,0),weight:2})
    return g.label+' · '+g.verdict+' · '+money(g.delta)+' · лидер '+money(g.leader.change)+' · остальные '+money(g.other)
  }))
  const control=(name,value,weight,page=5)=>{if(value)jobs.push({id:page===1?'':name,name,value,weight,page})}
  if(b.click>a.click)control('Оплата за клик',b.click-a.click,b.click/b.sales>a.click/a.sales?0.7:0.15)
  if(d.legs.every(Boolean))control('Рост средней стоимости доставки',Math.max(0,d.legs.reduce((s,t)=>s+t.rate,0)),0.8,1)
  control('Пересчёт стоимости услуг',b.adj-a.adj,1)
  const fee=burden(d).find(v=>v.name==='Эквайринг')
  if(fee?.gap>0)control(fee.name,fee.now-fee.old,0.9)
  const picked=shortlist(jobs.sort((x,y)=>Math.abs(y.value)*y.weight-Math.abs(x.value)*x.weight),groups.active)
  if(onQueue)onQueue(picked)
  add('Что проверить без повторов',picked.map(j=>lane(j)+' · '+j.name+' · '+money(j.value)+' · '+checkNext(j)))
  add('Начисления за сопоставимые дни',[d.days+' дн. · '+money(a.net)+' → '+money(b.net)+' · изменение '+money(b.net-a.net)])
  add('Доставка по направлениям',d.legs.filter(Boolean).map(l=>l.name+' · число операций '+money(l.volume)+' · стоимость операции '+money(l.rate)))
  add('Товары и продажи',d.sku.map(t=>t.s+' · '+t.q+' шт. · реализация '+money(t.sales)+' · начислено без пересчёта '+money(t.net)))
  add('Сценарии начислений, не прибыли',sim.cases.filter(c=>!c.name.startsWith('Логистика')||d.legs.every(Boolean)).map(c=>c.name+' · '+c.qty+' шт. · '+money(c.delta)))
  return sections
}
export function catalog(docs){
  return analyze(docs).sku.map(t=>({id:t.s,qty:t.q,net:t.net,returned:t.p[1].returned}))
}
