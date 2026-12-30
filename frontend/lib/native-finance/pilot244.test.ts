import { pilot244 } from './pilot244'
import { key239 } from './pilot239'
import { fingerprint469 } from './expenses469'
import { profit82 } from './profit82'
import { formatDriverMoney as rub } from './money'
import type { Group85 } from './plan85'

const period='2026-03-01/2026-03-31'
const row={sku:'001',period,qty:2,unit:100,cogs:200,extra:50,net:550,profit:300,
  sales:1000 as number|null,reason:'',refs:['Акт 1']}
function run(item=row, raw:string|null='["0,50","1","0.51"]', mismatch=0n) {
  const g={shop:{id:'А',market:'ozon',periods:['2026-02-01/2026-02-28',period],costScope:'local',
    native81:[item]},current:[item],before:new Map(),duplicate:false} as unknown as Group85
  const [card]=profit82(g.current,'А')
  const total={...card,sku:undefined,amount:BigInt(item.profit)+mismatch}
  const sections=[[card,{...card,store:'Б'}],[],[],[],[],[total,{...total,store:'Б'}]]
  const saved=raw===null?null:JSON.stringify([...JSON.parse(raw),fingerprint469(g.shop)])
  return pilot244(g,sections,{getItem:k=>k===key239(g.shop)?saved:null})
}
const cards=run()
const [owner,cover,threshold,sensitivity]=cards
if (owner.amount!==99n || owner.status!=='fact' || !cover.detail.includes(rub(201n)) ||
    cards.some(c=>c.store!=='А'||!c.detail.includes(period)||!c.detail.endsWith(' Источник: Акт 1')) ||
    cards.slice(1).some(c=>c.amount!==null)) throw Error('Сверка по магазину без повторного итога')
if (threshold.status!=='model' || !threshold.detail.includes(rub(670n)) ||
    !sensitivity.detail.includes(rub(69n)) || !sensitivity.detail.includes(rub(129n)) ||
    !sensitivity.detail.includes(rub(3000n,true))) throw Error('Чувствительность вклада, а не чистой прибыли')
if (!run(row,'["2","0","0"]')[2].detail.includes(rub(667n))) throw Error('Порог округляется вверх')
if (run(row,'["3","0","0"]')[0].amount!==0n || run(row,'["4","0","0"]')[0].amount!==-100n)
  throw Error('Ноль и убыток')
for (const sales of [null,0]) {
  const limited=run({...row,sales})
  if (limited[0].amount!==99n || limited[2].status!=='hold' || limited.some(r=>r.status==='model'))
    throw Error('Не подменять продажи начислениями')
}
if (run({...row,net:150,profit:-100})[2].status!=='hold') throw Error('Нет положительного вклада')
for (const bad of [run(row,null),run(row,'["0","","0"]'),run(row,undefined,1n),run({...row,extra:51})])
  if (bad.length!==1 || bad[0].status!=='hold' || bad[0].amount!==null) throw Error('Неполная сверка')
