export function trend(rows,days){
 const group=[0,1].map(i=>{
 const q=rows.reduce((s,t)=>s+t.p[i].q,0)
 const sales=rows.reduce((s,t)=>s+(t.p[i].values['Сумма реализации']||0),0)
 const leader=rows.slice().sort((x,y)=>y.p[i].q-x.p[i].q)[0]
 const fee=rows.reduce((s,t)=>{
 const v=t.p[i].values,skip=['Пересчёт стоимости услуг','Возврат суммы реализации','Сумма реализации']
 return s-Object.entries(v).reduce((n,[k,x])=>n+(skip.includes(k)?0:x),0)
 },0)
 const w=[0,7,14].map(j=>days>=j+7?rows.reduce((s,t)=>s+t.p[i].daily.slice(j,j+7).reduce((n,r)=>n+r,0),0):null)
 return {w,q,leader,share:q?100*leader.p[i].q/q:null,load:sales?100*fee/sales:null}
 })
 const [a,b]=group,delta=b.w.map((n,i)=>n-a.w[i])
 const signal=days<21||!a.q||!b.q?'Нет базы':delta.every(n=>n>0)?'Рост 3 из 3':delta.every(n=>n<0)?'Спад 3 из 3':delta.filter(n=>n>0).length===1?'Рост в 1 неделе':delta.every(n=>!n)?'Без изменений':'Неравномерно'
 return {a,b,signal}
}
export function category(t,days){
 const [x,y]=t.p,h=trend([t],days)
 if(!x.q)return x.count?'Без продаж ранее':'Впервые в отчётах'
 if(!y.q)return 'Нет текущих продаж'
 if(days<21)return 'Короткий период'
 const ret=p=>-(p.values['Возврат суммы реализации']||0)/p.q
 if(ret(y)>ret(x)&&y.returned)return 'Проверить возвраты'
 if(y.net<=0||y.net/y.q<x.net/x.q)return 'Восстановить начисления'
 if(y.q<x.q||h.signal==='Спад 3 из 3')return 'Проверить спрос'
 return h.signal==='Рост 3 из 3'&&x.net>0?'Кандидат на рост':y.q===x.q?'Объём стабилен':'Рост не подтверждён'
}
export function dependence(d){
 return [1,3,5].filter(n=>n<=d.sku.length).map(n=>{
 const select=i=>d.all.filter(t=>t.p[i].q).sort((x,y)=>y.p[i].values['Сумма реализации']-x.p[i].values['Сумма реализации']).slice(0,n)
 const current=select(1),previous=select(0)
 const calc=(rows,i)=>rows.reduce((s,t)=>s+t.p[i].values['Сумма реализации'],0)
 return {n,current,was:previous.length===n?100*calc(previous,0)/d.periods[0].sales:null,now:100*calc(current,1)/d.periods[1].sales,exposure:Math.round(calc(current,1)/10)}
 })
}
