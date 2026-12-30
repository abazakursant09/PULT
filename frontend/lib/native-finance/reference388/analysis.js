const check=x=>{if(!x)throw Error('Неполная база')}
const sum=(arr,fn=x=>x)=>arr.reduce((s,x)=>s+fn(x),0)
const sale='Сумма реализации',adj='Пересчёт стоимости услуг',direct='Логистика',reverse='Обратная логистика',click='Оплата за клик'
export function analyze(docs){
 const days=Math.min(...docs.map(d=>d.days))
 const catalog=new Map(),itemsMap=new Map()
 const periods=docs.map(({result,month},j)=>{
 const daily=Array(days).fill(0)
 let net=0,sold=0,count=0
 const totals=new Map(),counts=new Map()
 for(const [day,type,s,q,v,line,art,name,n=1] of result){
 if(day>days)continue
 const key=type.replace(/ - отмена начисления$/,'')
 count+=n;net+=v;check(Number.isSafeInteger(net))
 totals.set(key,(totals.get(key)||0)+v);counts.set(type,(counts.get(type)||0)+n)
 if(!itemsMap.has(key))itemsMap.set(key,{name:key,l:0,r:0,refs:[[],[]]})
 const t=itemsMap.get(key);t[j?'r':'l']+=v
 if(t.refs[j].length<3)t.refs[j].push(line)
 if(!s)continue
 if(!catalog.has(s))catalog.set(s,{s,articles:new Set(),names:new Set(),p:[0,1].map(()=>({net:0,values:Object.create(null),daily:Array(days).fill(0),refs:[],q:0,count:0,returned:false}))})
 const sku=catalog.get(s),p=sku.p[j]
 if(art)sku.articles.add(art);if(name)sku.names.add(name)
 const refs=((p.sources??=Object.create(null))[key]??=[]);if(refs.length<5)refs.push(line);p.count++;p.values[key]=(p.values[key]||0)+v
 if(key!==adj)p.net+=v
 if(key==='Возврат суммы реализации'||type===sale+' - отмена начисления')p.returned=true
 if(q){p.daily[day-1]+=q;daily[day-1]+=v;p.q+=q;sold+=q;if(p.refs.length<3)p.refs.push(line)}
 }
 const get=k=>totals.get(k)||0,sales=get(sale),freight=-get(direct)-get(reverse)
 check(sales>0&&sold>0&&sum(daily)===sales,'Проверьте продажи и отмены реализации: нет однозначной базы.')
 return {month,sold,net,base:net-get(adj),adj:get(adj),sales,freight,unit:Math.round(freight/sold),share:Math.round(10000*freight/sales),click:-get(click),daily,count,counts}
 })
 const [a,b]=periods,items=[...itemsMap.values()].map(t=>({...t,d:t.r-t.l})).sort((x,y)=>x.d-y.d)
 const legs=[direct,reverse].map(name=>{
 const t=itemsMap.get(name),l=-t?.l,r=-t?.r,n=a.counts.get(name),m=b.counts.get(name)
 if(!(n&&m&&l>0&&r>0))return null;
 const volume=Math.round(l*(m-n)/n)
 return {name,l,r,n,m,volume,rate:r-l-volume}
 })
 const groups=['Продажи в обоих периодах','Появились в отчёте','Продажи только сейчас','Нет строк сейчас','Строки есть, продаж нет','Остальные SKU'].map(label=>({label,items:[],value:0}))
 const sku=[],g=[]
 for(const t of catalog.values()){
 const [u,v]=t.p,q=u.q,w=v.q,delta=v.net-u.net
 const group=groups[q&&w?0:!u.count?1:w?2:!v.count?3:q?4:5]
 group.items.push({sku:t.s,delta,q,w});group.value+=delta
 if(w>q&&q){const volume=Math.round(u.net*(w-q)/q);g.push({sku:t.s,q,w,volume,rate:delta-volume,change:delta})}
 if(!w)continue
 const weeks=t.p.flatMap(p=>[0,7,14].map(i=>sum(p.daily.slice(i,i+7))))
 const mean=sum(weeks)/6,cv=days>=21&&Math.min(q,w)>=10&&Math.min(...weeks)>0?Math.round(Math.sqrt(sum(weeks,x=>(x-mean)**2)/6)*10000/mean):null
 sku.push({...t,names:[...t.names],articles:[...t.articles],q:w,sales:v.values[sale],net:v.net,delta:q?delta:null,weeks,cv,xyz:cv==null?'—':cv<=1000?'X':cv<=2500?'Y':'Z'})
 }
for(const [key,label] of [['net','abcNet'],['sales','abc']]){
 const total=sum(sku,t=>Math.max(0,t[key]));let n=0
 for(const t of sku.sort((a,b)=>b[key]-a[key]||a.s.localeCompare(b.s))){
 t[label]=t[key]<=0?'—':n<.8*total?'A':n<.95*total?'B':'C';n+=Math.max(0,t[key])
 t.step=t.net<=0?'Сверить удержания':t.delta<0?'Разобрать спад':'Проверить остаток'
 }}
 const both=groups[0].items.sort((a,b)=>a.delta-b.delta)
 const gain=sum(both,t=>Math.max(t.delta,0)),loss=groups[0].value-gain
 const top=periods.map((p,i)=>Math.round(10000*sum([...catalog.values()].map(t=>t.p[i].values[sale]||0).sort((a,b)=>b-a).slice(0,5))/p.sales))
 const shop={groups,gain,loss,top,leaders:both.filter(t=>t.delta>0).reverse().slice(0,5),adj:b.adj-a.adj,common:b.base-a.base-sum(groups,t=>t.value)}
 const growth={rows:g,count:g.filter(t=>t.rate<0).length,covered:g.filter(t=>t.rate<0&&t.change>=0).length}
 check(sku.length&&sum(sku,t=>t.sales)===b.sales)
 const all=[...catalog.values()].map(t=>({s:t.s,names:[...t.names],articles:[...t.articles],p:t.p}))
 return {periods,legs,items,sku,shop,growth,days,all}
}
