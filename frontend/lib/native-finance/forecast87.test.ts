import {forecast87,freeze87,next87} from './forecast87'
import type {Econ82,Shop82} from './economy82'
const jul='2026-07-01/2026-07-31',aug=next87(jul),sep=next87(aug)
if(next87('2023-12-01/2023-12-31')!=='2024-01-01/2024-01-31'||next87('2024-01-01/2024-01-31')!=='2024-02-01/2024-02-29')throw Error('boundary')
const row:Econ82={sku:'A',period:aug,qty:20,stock:5,unit:5000,profit:20000,cogs:100000,net:120000,extra:0,refs:['1'],missing:[],ads:0,refunds:0,logistics:0,commission:0,storage:0,other:0,pack:null,barcode:null,name:null,sales:120000,reason:''}
function group(a:string,b:string,id='A'){
  return {shop:{periods:[a,b],costScope:'user',market:'ozon',id} as Shop82,current:[{...row,period:b}],before:new Map([['A',{...row,period:a}]]),duplicate:false}
}
const prior=group(jul,aug)
const storage=new Map<string,string>()
const disk={getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)}
const [cards]=forecast87([prior],disk)
freeze87(prior.shop,cards,disk)
let locked=false
try{freeze87(prior.shop,cards,disk)}catch{locked=true}
if(!locked||forecast87([prior],disk)[3].length||forecast87([group(aug,sep,'B')],disk)[3].length)throw Error('scope')
const current=group(aug,sep)
const score=forecast87([current],disk)[3][0]
if(score.amount!==20000n-cards[0].amount!)throw Error('score')
current.current[0].pack=2
if(forecast87([current],disk)[3][0].amount!=null)throw Error('pack')

for(const market of ['ozon','wildberries','yandex']){
  let a=jul,b=aug
  for(let i=0;i<7;i++){
    const g=group(a,b,'cycles')
    g.shop.market=market as Shop82['market']
    const result=forecast87([g],disk)
    const d=result[0][0].draft87
    if(d?.history?.length!==i)throw Error('missing history '+market+' '+i)
    if(i&&result[3][0].amount===null)throw Error('lost score')
    if(i>=4&&!result[0][0].detail.includes('Проверка на двух'))throw Error('no validation')
    freeze87(g.shop,result[0],disk)
    a=b
    b=next87(b)
  }
}
