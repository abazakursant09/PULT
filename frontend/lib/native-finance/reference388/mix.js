const value=p=>p.values['Сумма реализации']||0
export function mix(d){
 const [a,b]=d.periods,avg=a.sales/a.sold
 const v=[0,0,0,0],loss=[]
 for(const t of d.all){
  const [x,y]=t.p
  if(x.q&&y.q){
   v[0]+=value(y)-value(x)*y.q/x.q
   v[1]+=(value(x)/x.q-avg)*(y.q-x.q)
   const gap=y.net-Math.round(x.net*y.q/x.q)
   if(gap<0)loss.push({t,gap,per:gap/b.sold})
  }else if(y.q)v[2]+=value(y)-avg*y.q
  else if(x.q)v[3]-=value(x)-avg*x.q
 }
 const rounded=(start,parts)=>{let n=start;return parts.map(x=>{const before=Math.round(n);n+=x;return Math.round(n)-before})}
 const mean=rounded(avg,v.map(n=>n/b.sold))
 const sales=rounded(a.sales,[avg*(b.sold-a.sold),...v])
 const costs=b.base-a.base-(b.sales-a.sales)
 if(sales.reduce((s,n)=>s+n,a.sales)!==b.sales||mean.reduce((s,n)=>s+n,Math.round(avg))!==Math.round(b.sales/b.sold))throw Error('Не сошлась средняя реализация')
 return {mean,sales,costs,loss:loss.sort((x,y)=>x.gap-y.gap)}
}
