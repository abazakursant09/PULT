import {decisions62} from './decisions62'
import {priority359} from './priority359'
import {save82,type Shop82} from './economy82'
import {key239} from './pilot239'
import {fingerprint469} from './expenses469'
import {owner159} from './owner159'

const periods = ['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
const sku = '001'
function shop(id:string,market:string,qty:number|null,net:number|null):Shop82 {
  return {id,market,label:id,costScope:'scope-'+id,periods,count:2,revision:'1',lines:[],suggestions:{},
    partial:market==='ozon'?null:{period:periods[1],rows:[{sku,realization:'100,00 ₽',
      realizationLabel:'Начисления',missing:['Неполные данные']}]},
    native81:periods.map(period=>({sku,period,barcode:null,pack:null,name:null,qty,sales:12000,
      net,ads:0,logistics:1000,commission:1000,refunds:0,stock:12,refs:['Акт '+id],missing:[]}))}
}
const wb = shop('store-A','wildberries',10,null)
const ym = shop('store-B','yandex',null,10000)
const oz = shop('store-C','ozon',10,10000)
const values = new Map<string,string>()
const disk = {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}}
const build = (shops:Shop82[]) => decisions62({shops,entries:[],goal:null,snapshot:null},disk)
const errors:string[] = []
function check(sections:ReturnType<typeof build>,s:Shop82,status:string,indexes:number[],tokens:string[]) {
  const result = priority359(sections,s.id)
  if (!result) {errors.push(s.id+': нет первого действия'); return}
  const {row,index} = result
  const visible = row.title+' '+row.action
  const targets = sections[index]?.rows.filter(t=>t.store===s.id && t.sku===row.sku) ?? []
  if (row.store!==s.id || row.status!==status || row.amount!==null || !indexes.includes(index) ||
      !row.action.trim() || row.action===row.title || targets.length!==1 ||
      !tokens.every(t=>visible.toLowerCase().includes(t)) ||
      [wb,ym,oz].some(other=>other!==s && (visible+row.detail).includes(other.id)))
    errors.push(s.id+' → '+index+' ('+targets.length+'): '+row.status+' · '+visible)
}
const shops = [wb,ym,oz]
const initial = build(shops)
check(initial,wb,'hold',[137,145],['номер отчёта','сводк','детализац'])
check(initial,ym,'hold',[137,145],['выкуп','заказ','sku'])
check(initial,oz,'hold',[89,145],['себестоимость','за штуку'])
if (priority359(initial,'другой магазин')!==null) errors.push('Чужой магазин получил действие')
for (const period of periods) save82(disk,oz,sku,period,[500,0])
const costs = build([...shops].reverse())
check(costs,oz,'check',[143],['налог','постоянные','прочие','0'])
check(costs,wb,'hold',[137,145],['номер отчёта'])
check(costs,ym,'hold',[137,145],['выкуп'])
disk.setItem(key239(oz),'["0","0","0"]')
const stale = build(shops)
if (!stale[143].rows.some(r=>r.store===oz.id && r.status==='hold' && r.amount===null &&
    r.action.includes('подтвердите расходы повторно')))
  errors.push('Нет запроса на повторное подтверждение старых расходов Ozon')
disk.setItem(key239(oz),JSON.stringify(['0','0','0',fingerprint469(owner159(oz))]))
const ready = build(shops)
if (!ready[143].rows.some(r=>r.store===oz.id && r.status==='fact' && r.amount===5000n))
  errors.push('Явные нули не подтвердили прибыль Ozon')
for (const s of [wb,ym]) {
  if (priority359(ready,s.id)?.row.status!=='hold') errors.push('Чужие расходы сняли HOLD: '+s.id)
}
if (errors.length) throw Error(errors.join('\n'))
