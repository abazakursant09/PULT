import {optimize85} from './optimize85'
import {key85,read85} from './plan85'
import type {Shop82} from './economy82'
const make=(cost:number,gain:number,max:number)=>({sku:'A',max,cost:BigInt(cost),gain:BigInt(gain),stock:1,demand:10})
const trap=optimize85([make(6,12,1),make(5,9,2)],10n)
if(trap?.join()!=='0,2')throw Error('greedy trap')
for(let k=0;k<600;k++){
  const limit=BigInt(k%47)
  const lots=[make(k%7+1,k%13+1,3),make(k%9+2,k%17+1,5),make(k%11+1,k%19+1,4)]
  const value=(q:number[],key:'cost'|'gain')=>lots.reduce((a,x,i)=>a+BigInt(q[i])*x[key],0n)
  let best=0n,spend=0n
  for(let a=0;a<=3;a++)for(let b=0;b<=5;b++)for(let c=0;c<=4;c++){
    const v=value([a,b,c],'gain'),p=value([a,b,c],'cost')
    if(p<=limit&&(v>best||v===best&&p<spend)){best=v;spend=p}
  }
  const q=optimize85(lots,limit)
  if(!q||value(q,'gain')!==best||value(q,'cost')!==spend||q.some((n,i)=>n<0||n>lots[i].max))throw Error('case '+k)
}
const shop={market:'ozon',costScope:'self',id:'A',periods:['p','q'],native81:[{}]} as unknown as Shop82
const second={...shop,id:'B'}
const key=key85([shop,second])
const d={getItem:(k:string)=>k===key?'["100","60","25","5"]':null}
if(!key||!read85(key85([second,shop]),d)||read85(key85([shop]),d)||
  read85(key85([shop,{...second,periods:['q','r']}]),d)||read85(key85([{...shop,costScope:'other'},second]),d))throw Error('budget scope')
if(optimize85([make(100001,1,1000000),make(100000,1,1000000)],9000000000n)!==null)throw Error('limit')

