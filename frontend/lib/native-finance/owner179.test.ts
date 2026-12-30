import type { Group85 } from './plan85'
import { follow148,mark148,type Choice148 } from './follow148'
import { history179,owner179 } from './owner179'

const a='2024-02-01/2024-02-29', b='2024-03-01/2024-03-31'
const old={sku:'01',period:a,profit:2900,reason:'',refs:['Акт 1'],pack:1,barcode:'001'}
const now={...old,period:b,profit:3150,refs:['Акт 2']}
const g={shop:{id:'А',market:'ozon',costScope:'scope',periods:[a,b]},current:[now],
  before:new Map([['01',old]]),duplicate:false} as unknown as Group85
const data=new Map<string,string>(), reads:string[]=[]
const disk={getItem:(k:string)=>{reads.push(k);return data.get(k)??null},
  setItem:(k:string,v:string)=>{data.set(k,v)}}
function save(period:string) {
  const row={...g.current[0],...(period===b?now:old),period}
  const sample={...g,current:[row],shop:{...g.shop,periods:[a,period]}}
  const card:Choice148={store:'А',sku:'01',title:'Цена',detail:'',action:'Сверить скидку',status:'check',amount:null}
  follow148([sample],[[card]])
  mark148(disk,sample.shop,card.mark148!)
}
save(a);save(b);save('2023-10-01/2023-10-31');save('2023-09-01/2023-09-30')
reads.length=0
const cards=history179(g,disk)
if (reads.length!==6 || cards.length!==3 || reads.some(k=>k.includes('2023-09'))) throw Error('Окно шести месяцев')
const [fact,pending,stale]=owner179(g,[],disk)
if (fact.amount!==50n || !fact.detail.includes(' Источник: Акт 1; Акт 2') || !fact.detail.includes('Сверить скидку'))
  throw Error('Сверка с поправкой на 29 и 31 день')
if (pending.status!=='check' || !pending.action.includes('2024-04') || stale.status!=='hold' ||
    !stale.detail.includes('2023-10') || !stale.detail.includes('Сверить скидку')) throw Error('Ожидание и архив')
if (history179({...g,shop:{...g.shop,id:'Б'}},disk).length) throw Error('Чужой магазин')
if (history179({...g,current:[{...g.current[0],profit:1}]},disk)[0].status!=='hold') throw Error('Смена базы')
if (history179({...g,duplicate:true},disk).some(r=>r.status!=='hold')) throw Error('Дубли выгрузки')
const key=reads[0], raw=data.get(key)!
data.set(key,JSON.stringify([...JSON.parse(raw),...JSON.parse(raw)]))
if (history179(g,disk)[0].status!=='hold') throw Error('Дубли отметок')
data.set(key,'{')
if (!history179(g,disk).some(r=>r.amount===50n)) throw Error('Сохранить доступные месяцы')
if (owner179(g,[],{getItem:()=>{throw Error('нет доступа')}}).length>3) throw Error('Лимит карточек')
