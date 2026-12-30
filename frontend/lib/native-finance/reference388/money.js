const sale='Сумма реализации',ret='Возврат суммы реализации',adj='Пересчёт стоимости услуг'
const sum=(list,f)=>list.reduce((v,t)=>v+f(t),0)
const fees=['Баллы за скидки','Вознаграждение за продажу','Возврат вознаграждения']
export function finance(d){
 return d.periods.map((p,i)=>{
 const items=d.items.map(t=>{
 const v=i?t.r:t.l,linked=sum(d.all,s=>s.p[i].values[t.name]||0)
 return {k:t.name,v,linked,shared:v-linked}
 })
 if(sum(items,t=>t.linked)!==sum(d.all,t=>t.p[i].net+(t.p[i].values[adj]||0)))throw Error('Не сошлись суммы SKU')
 const rows=items.filter(t=>![sale,ret,adj].includes(t.k))
 const linked=-sum(rows,t=>t.linked),shared=-sum(rows,t=>t.shared),load=linked+shared
 const refund=-sum(items,t=>t.k===ret?t.v:0)
 const fixed=-sum(rows,t=>['Подписка Premium','Аналитика Premium'].includes(t.k)?t.v:0)
 const variable=sum(rows,t=>[...fees,'Логистика','Обратная логистика','Эквайринг','Доставка до места выдачи'].includes(t.k)?t.v:0)
 const rest=p.base-(p.sales+variable)+fixed
 if(p.sales-load-refund!==p.base||p.base+p.adj!==p.net||p.sales+variable-fixed+rest!==p.base)throw Error('Не сходятся начисления')
 return {linked,shared,load,refund,fixed,variable,rest,rows}
 })
}
export function explain(t,a,b){
 if(!t.refs[0].length)return 'Впервые в сравнении · проверьте дату начала услуги'
 if(!t.refs[1].length)return 'Нет во втором периоде · проверьте следующую выгрузку'
 if(t.name===ret)return 'Сторно продаж · не тариф'
 if(fees.includes(t.name))return 'Сопоставьте с баллами и возвратом комиссии'
 if(t.gap==null)return 'Нет сопоставимой базы'
 const vsSales=t.now*a.sales>t.old*b.sales,vsUnits=t.now*a.sold>t.old*b.sold
 return 'Оба периода · '+(vsSales&&vsUnits?'быстрее реализации и штук':vsSales?'быстрее реализации, не штук':vsUnits?'быстрее штук, не реализации':'не опережает продажи')
}
export function splitGap({t,delta}){
 const [x,y]=t.p
 const map=new Map()
 for(const k of new Set([...Object.keys(x.values),...Object.keys(y.values)])){
 if(k===adj)continue
 const key=fees.includes(k)?'Баллы и комиссия':k
 const old=map.get(key)||[0,0]
 map.set(key,[old[0]+(x.values[k]||0),old[1]+(y.values[k]||0)])
 }
 let run=0
 const parts=[...map].sort(([a],[b])=>a.localeCompare(b,'ru')).map(([name,[v,w]])=>{
 const before=Math.round(run*y.q/x.q);run+=v
 return {name,delta:Math.round(run*y.q/x.q)-before-w}
 }).sort((a,b)=>b.delta-a.delta)
 if(sum(parts,p=>p.delta)!==delta)throw Error('Не сошлись статьи SKU')
 return parts
}
