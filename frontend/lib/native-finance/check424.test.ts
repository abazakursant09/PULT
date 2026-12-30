import { economy82, save82, type Shop82 } from './economy82'
import { freeze87, pinKey87, type Card87 } from './forecast87'
import { key239 } from './pilot239'
import { fingerprint469 } from './expenses469'

const periods = ['2026-07-01/2026-07-31','2026-08-01/2026-08-31','2026-09-01/2026-09-30']
const memory = new Map<string,string>()
const disk = {
  getItem: (key:string) => memory.get(key) ?? null,
  setItem: (key:string,value:string) => { memory.set(key,value) },
  removeItem: (key:string) => { memory.delete(key) },
}
function shop(market:string, start=0): Shop82 {
  const dates = periods.slice(start,start+2)
  return { id:market, label:market, market, costScope:'synthetic', revision:'v'+start,
    periods:dates, count:2, lines:[], suggestions:{},
    native81:dates.flatMap(period=>['01','02'].map(sku=>({
      period,sku,qty:10,sales:10000,net:8000,commission:1000,ads:500,logistics:500,storage:0,
      other:0,refunds:0,stock:30,barcode:null,pack:null,name:null,missing:[],refs:[market+' '+period+' '+sku],
    }))) }
}
function price(s:Shop82) {
  save82(disk,s,'','',[500,100],true)
  disk.setItem(key239(s),JSON.stringify(['1','2','3',fingerprint469(s)]))
}
type Report = ReturnType<typeof economy82>
const local = (report:Report,i:number,s:Shop82) => report[i].rows.filter(r=>r.store===s.id)
function assert(ok:boolean,message:string) { if (!ok) throw Error(message) }

function blocked(report:Report,s:Shop82) {
  for (const i of [0,5,26,42,54,60]) {
    const rows=local(report,i,s)
    assert(rows.length>0 && rows.every(r=>r.status==='hold' && r.amount===null),
      'Ложный результат в разделе '+i+' магазина '+s.id)
  }
}
const oz=shop('ozon'), wb=shop('wildberries'), ym=shop('yandex')
ym.native81!.forEach(r=>{r.qty=null;r.sales=null})
price(wb)
const report=()=>economy82([oz,wb,ym],disk)
const [a,b]=oz.native81!.slice(2)
a.net!-=1
const incomplete=report()
blocked(incomplete,oz)
assert(local(incomplete,0,oz).some(r=>r.sku==='01' && r.detail.includes('0,01')),
  'Расхождение в копейку скрыто запросом цены')
price(oz)
b.net!+=1
const opposed=report()
blocked(opposed,oz)
assert(local(opposed,54,wb)[0]?.amount===3400n && local(opposed,54,wb)[0]?.status==='fact',
  'Ошибка Ozon затронула результат WB')
assert(local(opposed,0,ym).every(r=>r.status==='hold' && r.amount===null) &&
  local(opposed,54,ym)[0]?.status==='hold','Платёж ЯМ не подтверждает количество')

// Исправленная выгрузка возвращает итог без переноса старой блокировки.
const fixed=shop('ozon')
fixed.revision='исправление'
const pending=economy82([fixed,wb,ym],disk)
assert(local(pending,5,fixed)[0]?.amount===4000n && local(pending,54,fixed)[0]?.status==='hold' &&
  local(pending,54,fixed)[0]?.amount===null,'Исправленный вклад не подтверждает прежние расходы')
disk.setItem(key239(fixed),JSON.stringify(['1','2','3',fingerprint469(fixed)]))
const clean=economy82([fixed,wb,ym],disk)
assert(local(clean,5,fixed)[0]?.amount===4000n && local(clean,54,fixed)[0]?.amount===3400n,
  'Вклад и итог после расходов при замене')
assert(local(clean,0,fixed).length===2 && local(clean,0,fixed).every(r=>r.amount===2000n),
  'Сумма по SKU не равна сумме магазина')
const drafts:Card87[]=clean[26].rows
assert(freeze87(fixed,drafts,disk)===2,'Закрепляются только SKU выбранного магазина')
const key=pinKey87(fixed,periods[2])
const pinned=disk.getItem(key)!
assert(!!pinned && disk.getItem(pinKey87(wb,periods[2]))===null,'Чужой прогноз в хранилище')
let locked=false
try { freeze87(fixed,drafts,disk) } catch { locked=true }
assert(locked && disk.getItem(key)===pinned,'План переписан задним числом')

const next=shop('ozon',1)
price(next)
const score=()=>economy82([next],disk)
const scored=score()
assert(local(scored,28,next)[0]?.status==='fact' && local(scored,29,next).length===2 &&
  local(scored,29,next).every(r=>r.status==='fact' && typeof r.amount==='bigint'),
  'Не сопоставлен корректный план')
const prior=next.native81![0]
prior.ads!+=1
prior.logistics!-=1
const changed=score()
assert(local(changed,28,next)[0]?.status!=='fact' &&
  local(changed,29,next).some(r=>r.sku==='01' && r.status==='hold' && r.amount===null) &&
  local(changed,29,next).some(r=>r.sku==='02' && r.status==='fact'),
  'Изменена исходная разбивка без изменения итога: сверять можно только второй SKU')
prior.ads!-=1
prior.logistics!+=1
const copied=JSON.parse(pinned)
for (const p of copied) p.scope='другой владелец'
disk.setItem(key,JSON.stringify(copied))
const foreign=score()
assert(local(foreign,28,next)[0]?.status==='hold' && !local(foreign,29,next).some(r=>r.status==='fact'),
  'Нельзя засчитывать прогноз другого владельца')
disk.setItem(key,pinned)
next.native81![2].net!+=1
blocked(score(),next)
assert(disk.getItem(key)===pinned,'Сверка не должна менять исходный план')
