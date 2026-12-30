import { forecast87, freeze87, next87, pinKey87 } from './forecast87'
import type { Group85 } from './plan85'
import type { Shop82, Econ82 } from './economy82'

const jul='2026-07-01/2026-07-31', aug=next87(jul), sep=next87(aug)
function row(i:number,period:string):Econ82 {
  const qty=25+i%16+(period===sep?(i%2===0?4:-3):0),price=11000+1000*(i%6)
  const net=qty*(8500+900*(i%6))
  return {sku:String(100001+i),qty,period,sales:price*qty,net,stock:8,barcode:null,pack:null,name:null,
    ads:600*qty,logistics:800*qty,commission:qty*price/10,storage:null,other:null,refunds:null,
    profit:net-5100*qty,unit:5000,cogs:5000*qty,extra:100*qty,refs:[period],missing:[],reason:''}
}
function group(a:string,b:string,id='A',count=1):Group85 {
  const current=Array.from({length:count},(_,i)=>row(i,b))
  return {shop:{id,market:'ozon',costScope:'local',revision:b,periods:[a,b]} as Shop82,current,
    before:new Map(current.map((r,i)=>[r.sku,row(i,a)])),duplicate:false}
}
const data=new Map<string,string>()
const disk={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)}
const a=group(jul,aug,'A',400), b=group(aug,sep,'A',400)
for(const r of b.before.values()) r.stock=null
const cards=forecast87([a],disk)[0]
if (freeze87(a.shop,cards,disk)!==400) throw Error('Не сохранён весь магазин')
const result=forecast87([b],disk)
if (!result[2][0].title.includes('400 из 400') || result[3].length!==400 ||
    !result[2][0].detail.replace(/\s/g,'').includes('739320,00') ||
    result[0].some(c=>c.draft87?.history?.length!==1)) throw Error('Окно Ozon')
const original=b.before.get('100001')!
original.commission!++
original.ads!--
const revised=forecast87([b],disk)
if (revised[3].find(c=>c.sku===original.sku)?.status!=='hold' ||
    revised[0][0].draft87?.history?.length || !revised[2][0].title.includes('399 из 400'))
  throw Error('Пересмотр исходного месяца при прежнем вкладе')
const foreign=group(aug,sep,'B')
data.set(pinKey87(foreign.shop,sep),data.get(pinKey87(a.shop,sep))!)
if (forecast87([foreign],disk)[3].some(c=>c.amount!==null)) throw Error('Чужой магазин')
for(const g of [group(jul,sep),group('2026-08-02/2026-08-31',sep),group(aug,'2026-09-01/2026-09-29')])
  if(forecast87([g],disk).flat().some(c=>c.status!=='hold')) throw Error('Неполный месяц или пропуск')
if(forecast87([a,a],disk).flat().some(c=>c.status!=='hold')) throw Error('Повтор магазина')
const duplicate=group(aug,sep)
duplicate.current.push(duplicate.current[0])
if(forecast87([duplicate],disk)[3].some(c=>c.amount!==null)) throw Error('Повтор факта')
