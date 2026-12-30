import { decisions62 } from './decisions62'
import { save82, type Shop82 } from './economy82'
import { owner159 } from './owner159'
import { fingerprint469 } from './expenses469'
import { key239 } from './pilot239'
import { owner529 } from './owner529'

const periods=['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
const memory=new Map<string,string>()
const disk={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>{memory.set(k,v)}}

// Synthetic confirmed quantities for all three, not a claim about native YM order reports.
function shop(market:string):Shop82 {
  return {id:'shop-'+market,market,label:market,costScope:'owner-A',revision:'v1',
    periods,count:2,lines:[],suggestions:{},native81:periods.map(period=>({
      period,sku:'001',name:null,pack:null,barcode:null,qty:10,stock:2,
      sales:12000,commission:1000,logistics:1000,ads:0,storage:0,refunds:0,other:0,net:10000,
      missing:[],refs:[market+' '+period+' строка 5'],
    }))}
}
const shops=['ozon','wildberries','yandex'].map(shop)
const [oz,wb,ym]=shops
function confirm(s:Shop82,values:string[]) {
  disk.setItem(key239(s),JSON.stringify([...values,fingerprint469(owner159(s))]))
}
function run(list=shops) {
  const sections=decisions62({shops:list,entries:[],goal:null,snapshot:null},disk)
  const local=(i:number,s:Shop82)=>{
    const rows=sections[i].rows.filter(r=>r.store===s.id)
    if(rows.length!==1)throw Error('Ожидался один итог: '+i+' '+s.id)
    return rows[0]
  }
  return {local,total:owner529(list,sections)}
}
function blocked(result:ReturnType<typeof run>,s:Shop82) {
  const owner=result.local(143,s)
  if(owner.status!=='hold'||owner.amount!==null||result.total.status!=='hold'||result.total.amount!==null)
    throw Error('Неполный магазин попал в общий итог: '+s.id)
}
for(const s of shops)save82(disk,s,'001','',[500,100],true)
confirm(oz,['10','20','10'])
confirm(ym,['41,01','0','0'])
blocked(run(),wb)
confirm(wb,['0','0','0'])
const ready=run()
// Each contribution = 10000 − 10 × (500 + 100). Platform charges are already in net.
for(const s of shops)if(ready.local(131,s).amount!==4000n)throw Error('Вклад после затрат SKU')
if(ready.local(143,oz).amount!==0n||ready.local(143,wb).amount!==4000n||
   ready.local(143,ym).amount!==-101n||ready.total.status!=='fact'||ready.total.amount!==3899n||
   ready.total.store!==undefined)throw Error('Ноль, убыток и расходы должны учитываться один раз')
confirm(ym,['80','0','0'])
const zero=run()
if(zero.total.status!=='fact'||zero.total.amount!==0n)throw Error('Подтверждённый итог ноль')
confirm(ym,['41,01','0','0'])

const now=oz.native81![1]
now.net!-=1
const conflict=run()
blocked(conflict,oz)
if(conflict.local(131,oz).amount!==null||conflict.local(143,wb).amount!==4000n)
  throw Error('Расхождение в копейку не должно скрываться или менять другой магазин')
now.logistics!+=1
const stale=run()
if(stale.local(131,oz).amount!==3999n)throw Error('Исправленный вклад должен быть доступен')
blocked(stale,oz)
confirm(oz,['10','20','10'])
if(run().total.amount!==3898n)throw Error('Повторное подтверждение после исправления')

const foreign={...wb,costScope:'owner-B'}
save82(disk,foreign,'001','',[500,100],true)
disk.setItem(key239(foreign),disk.getItem(key239(wb))!)
const copied=run([oz,foreign,ym])
if(copied.local(131,foreign).amount!==4000n)throw Error('Проверка изоляции требует сверенного вклада')
blocked(copied,foreign)
if(run([ym,wb,oz]).total.amount!==3898n)throw Error('Чужой ввод не должен менять исходный итог')
