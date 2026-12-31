export function shareAdj(d){
 const [x,y]=d.periods
 return y.net>x.net&&y.adj>x.adj?100*(y.adj-x.adj)/(y.net-x.net):null
}
export function shortlist(jobs,groups){
 const used=new Set(),out=[]
 for(const j of jobs){
 const ids=j.page===6?groups.find(g=>g.key===j.id)?.members.map(t=>t.s)||[]:j.page===3?[j.id]:[j.id||'logistics']
 if(!ids.length||ids.some(id=>used.has(id)))continue
 ids.forEach(id=>used.add(id));out.push(j)
 if(out.length===3)break
 }
 return out
}
