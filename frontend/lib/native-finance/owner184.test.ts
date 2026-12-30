import { owner184 } from './owner184'
import { follow148,mark148,type Choice148 } from './follow148'
import type { Group85 } from './plan85'
import { formatDriverMoney as rub } from './money'

const a='2024-02-01/2024-02-29', b='2024-03-01/2024-03-31'
const old={sku:'01',period:a,qty:29,profit:2900,reason:'',refs:['Акт 1'],pack:1,barcode:'001'}
const now={...old,period:b,qty:35,profit:3150,refs:['Акт 2']}
const g={shop:{id:'А',market:'ozon',costScope:'local',periods:[a,b]},current:[now],
  before:new Map([['01',old]]),duplicate:false} as unknown as Group85
const data=new Map<string,string>()
const disk={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,v:string)=>{data.set(key,v)}}
const previous={...g,shop:{...g.shop,periods:['2024-01-01/2024-01-31',a]},current:[g.before.get('01')!]}
const card:Choice148={store:'А',sku:'01',title:'Цена',action:'Проверить скидку',status:'model',detail:'',amount:null}
follow148([previous],[[card]])
mark148(disk,previous.shop,card.mark148!)
const profit:Choice148={...card,status:'fact',amount:3150n}
const [fact] = owner184(g,[[{...profit,store:'Б',amount:1n},profit]],disk)
if (fact?.amount!==50n || fact.status!=='fact' || fact.sku!=='01' || fact.store!=='А' ||
    !fact.action.includes('объём')) throw Error('База 3100, объём +400, вклад на штуку −350')
for (const s of [rub(3100n),rub(400n,true),rub(-350n,true),'Проверить скидку',' Источник: Акт 1; Акт 2'])
  if (!fact.detail.includes(s)) throw Error(s)
const change=(patch:Partial<typeof now>)=>owner184({...g,current:[{...g.current[0],...patch}]},[],disk)
if (!change({qty:31,profit:1000})[0]?.action.includes('себестоимость')) throw Error('Приоритет ставки')
for (const patch of [{pack:2},{barcode:'002'},{qty:0},{refs:[]},{reason:'Нет затрат'}])
  if (change(patch).length) throw Error('Несопоставимый факт')
if (owner184({...g,before:new Map([['01',{...previous.current[0],profit:2901}]])},[],disk).length ||
    owner184({...g,current:[...g.current,...g.current]},[],disk).length ||
    owner184(g,[[{...profit,amount:0n}]],disk).length || owner184(g,[],undefined).length)
  throw Error('Редакция, повтор или отсутствие отметки')
const [key,raw]=[...data][0]
data.set(key,JSON.stringify([...JSON.parse(raw),...JSON.parse(raw)]))
if (owner184(g,[],disk).length) throw Error('Повтор решения')
