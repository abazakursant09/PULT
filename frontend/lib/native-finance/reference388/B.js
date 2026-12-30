export function recovery(t){
 const [x,y]=t.p
 if(!x.q||!y.q||y.net<=0||x.net<=0)return null
 const target=Number((BigInt(x.net)*BigInt(y.q)+BigInt(y.net)-BigInt(1))/BigInt(y.net))
 const restored=Math.round(x.net*y.q/x.q)
 return {target,extra:Math.max(0,target-y.q),restored,atTarget:Math.round(target*y.net/y.q)}
}
export function cause(t){
 const [x,y]=t.p
 const fee=['Баллы за скидки','Вознаграждение за продажу','Возврат вознаграждения']
 const names=new Set([...Object.keys(x.values),...Object.keys(y.values)])
 const parts=new Map()
 for(const k of names){
 if(k==='Пересчёт стоимости услуг')continue
 const label=fee.includes(k)?'Баллы и вознаграждение':k
 parts.set(label,(parts.get(label)||0)+(y.values[k]||0)-(x.values[k]||0))
 }
 return [...parts].sort((a,b)=>a[1]-b[1])
}
