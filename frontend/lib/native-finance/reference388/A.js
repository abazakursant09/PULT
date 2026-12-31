export function burden(d){
 const [a,b]=d.periods
 return d.items.filter(t=>t.l<0||t.r<0).map(t=>{
 const old=-t.l,now=-t.r,comparable=old>0&&now>=0&&t.refs[1].length>0
 const gap=comparable?now-Math.round(old*b.sales/a.sales):null
 return {...t,old,now,gap,per:[old/a.sold,now/b.sold],share:[old*10000/a.sales,now*10000/b.sales],flag:gap===null?(!t.refs[0].length?'Новая строка':!t.refs[1].length?'Нет строк сейчас':'Смена знака'):gap>0?'Доля выросла':gap<0?'Доля снизилась':'Без изменений'}
 }).sort((x,y)=>(y.gap??-Infinity)-(x.gap??-Infinity)||x.d-y.d)
}
