const sum=(list,f)=>list.reduce((v,t)=>v+f(t),0)
const sale='Сумма реализации',ret='Возврат суммы реализации'
export function breakdown(rows){
 const read=(p,k)=>p.values[k]||0
 const p=[0,1].map(i=>{
 const list=rows.map(t=>t.p[i]),get=k=>sum(list,v=>read(v,k))
 return {q:sum(list,v=>v.q),sales:get(sale),net:sum(list,v=>v.net),direct:get('Логистика'),back:get('Обратная логистика'),ret:get(ret),fee:get('Вознаграждение за продажу')+get('Возврат вознаграждения')+get('Баллы за скидки')}
 })
 const [x,y]=p,delta=y.net-x.net
 const qty=x.q?Math.round(x.sales*(y.q-x.q)/x.q):null
 const parts=qty==null?[['Реализация без базы',y.sales-x.sales]]:[['Количество при прежней реализации на штуку',qty],['Средняя реализация и состав продаж',y.sales-x.sales-qty]]
 for(const [k,l] of [['direct','Прямая логистика'],['back','Обратная логистика'],['ret','Возврат реализации'],['fee','Вознаграждение, его возврат и баллы']])parts.push([l,y[k]-x[k]])
 parts.push(['Остальные статьи',delta-sum(parts,r=>r[1])])
 return {rows,p,delta,parts,up:sum(rows,t=>Math.max(0,t.p[1].q-t.p[0].q)),down:sum(rows,t=>Math.max(0,t.p[0].q-t.p[1].q))}
}
const norm=s=>s.toLowerCase().replace(/ё/g,'е').trim()
function family(t){
 if(t.articles.length!==1||!t.names.length)return ''
 const tokens=norm(t.articles[0]).replace(/^\d+[_ -]+/,'').match(/[a-zа-я]+/g)
 if(!tokens||tokens[0].length<3)return ''
 return tokens[0]
}
function words(t){return norm(t.names.join(' ')).match(/[а-яa-z]{3,}/g)||[]}
export function cluster(all){
 const map=new Map(),out=[]
 for(const t of all){
 const k=family(t);if(!k)continue
 if(!map.has(k))map.set(k,[])
 map.get(k).push(t)
 }
 for(const [key,items] of map){
 const counts=new Map()
 for(const t of items)for(const w of new Set(words(t)))counts.set(w,(counts.get(w)||0)+1)
 const common=[...counts].filter(([w])=>!['для','или','под','без','при','над'].includes(w)).sort((a,b)=>b[1]-a[1]||b[0].length-a[0].length)[0]
 if(!common||common[1]<2)continue
 const rows=items.filter(t=>words(t).includes(common[0]))
 const stem=t=>norm(t.articles[0]).replace(/[_ ]*new$/,'').replace(/[_ ]*\(\d+\)$/,'').trim()
 const sets=[...new Set(rows.map(stem))].map(s=>rows.filter(t=>stem(t)===s)).filter(g=>g.length>1&&g.length<rows.length)
 out.push({key,label:key.toUpperCase()+' · '+rows[0].names[0].split(' ').slice(0,2).join(' '),rows,sets})
 }
 return out
}
