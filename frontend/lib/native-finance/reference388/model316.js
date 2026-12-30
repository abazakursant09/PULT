import {cluster,breakdown} from './groups.js'
const sum=(list,f)=>list.reduce((v,t)=>v+f(t),0)
const labels=[]
export function analyzeGroup(members){
 const base=breakdown(members),[old,now]=base.p
 const lines=members.map(t=>({...t,change:t.p[1].net-t.p[0].net}))
 const leader=lines.slice().sort((x,y)=>y.change-x.change)[0]
 const entrants=lines.filter(t=>!t.p[0].q&&t.p[1].q)
 const exits=lines.filter(t=>t.p[0].q&&!t.p[1].q)
 const matched=lines.filter(t=>t.p.every(p=>p.q))
 const moving=sum(matched,t=>Math.round(t.p[0].net*(t.p[1].q-t.p[0].q)/t.p[0].q))
 const parts=[['Продажи только во втором периоде',sum(entrants,t=>t.change)],['Продажи только в первом периоде',sum(exits,t=>t.change)],['Количество у сопоставимых SKU',moving],['Начисления на штуку у тех же SKU',sum(matched,t=>t.change)-moving],['Без продаж в обоих периодах',sum(lines.filter(t=>!t.p.some(p=>p.q)),t=>t.change)]]
 const unitDown=old.q&&now.q&&now.net*old.q<old.net*now.q
 const conflict=leader?.change>0&&base.delta<=0
 const expanding=base.delta>0&&now.net>0&&now.q>old.q
 const other=base.delta-(leader?.change||0)
 const verdict=conflict?'Рост карточки не перекрыл спад остальных':now.q>old.q&&base.delta<=0?'Продано больше, начислено не больше':base.delta<=0?'Проверить спад':unitDown?'Рост при снижении начислений на штуку':expanding?'Проверить устойчивость роста':'Рост начислений без роста количества'
 return {...base,leader,lines,partsBySKU:parts,unitDown,conflict,expanding,other,verdict}
}
export function portfolio(data){
 const all=data.all,choices=data.decisions||{},names=data.names316||{}
 const booked=new Set()
 const sets=[...cluster(all),...(data.custom316||[]).map(key=>({key,label:'Моя группа',rows:[],sets:[]}))]
 const rows=sets.map(c=>{
 const choice=Object.hasOwn(choices,c.key)?choices[c.key]:null
 const members=choice===false?[]:choice?all.filter(t=>choice.includes(t.s)):c.rows
 for(const t of members){if(booked.has(t.s))throw Error('Повтор SKU');booked.add(t.s)}
 const label=names[c.key]||labels.find(([r])=>r.test(c.rows[0]?.names[0]))?.[1]||c.label
 return {...c,...analyzeGroup(members),rows:c.rows,members,choice,label,status:choice===false?'Отклонено':choice?'Подтверждено':'Гипотеза'}
 })
 const active=rows.filter(g=>g.members.length).sort((a,b)=>b.delta-a.delta)
 const rest=breakdown(all.filter(t=>!booked.has(t.s)))
 const common=data.periods.map((p,i)=>p.base-sum(all,t=>t.p[i].net))
 const [x,y]=data.periods
 const check=sum(active,g=>g.delta)+rest.delta+common[1]-common[0]+y.adj-x.adj
 if(check!==y.net-x.net)throw Error('Проверьте состав групп')
 return {rows,active,rest,common,check,up:active.filter(g=>g.expanding),down:active.filter(g=>g.delta<0).reverse()}
}
