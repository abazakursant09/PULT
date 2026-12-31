import { forecast87, freeze87, next87 } from './forecast87'
import type { Econ82, Shop82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const july='2026-07-01/2026-07-31', august=next87(july), september=next87(august)
function verify(errors:number[]) {
  const data=new Map<string,string>()
  const disk={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)}
  function group(a:string,b:string) {
    const current=errors.map((_,i):Econ82=>({sku:String(i+1),period:b,qty:20,stock:5,unit:5000,
      profit:20000,cogs:100000,net:120000,extra:0,refs:['Строка '+i],missing:[],ads:0,
      refunds:0,logistics:0,commission:0,storage:0,other:0,pack:null,barcode:null,name:null,sales:120000,reason:''}))
    return {shop:{periods:[a,b],costScope:'test',market:'ozon',id:'А'} as Shop82,current,
      before:new Map(current.map(r=>[r.sku,{...r,period:a}])),duplicate:false}
  }
  const prior=group(july,august), actual=group(august,september)
  const [cards]=forecast87([prior],disk)
  freeze87(prior.shop,cards,disk)
  let plan=0n
  for (const [i,r] of actual.current.entries()) {
    const base=cards[i].amount!
    plan+=base
    r.profit=Number(base)+errors[i]
    r.net=r.sales=r.cogs!+r.profit
  }
  const [,,[report],lines]=forecast87([actual],disk)
  const sum=errors.reduce((s,v)=>s+BigInt(v),0n)
  if (!report.detail.includes('План: '+rub(plan)) || !report.detail.includes('Факт: '+rub(plan+sum)) ||
      !report.detail.includes('Факт минус план: '+rub(sum,true)) || lines.length!==errors.length ||
      lines.some(r=>r.amount!==BigInt(errors[Number(r.sku)-1]) || !r.detail.includes(' Источник: Строка ')))
    throw Error('Изменились суммы или источники сверки.')
  return report.detail+' '+report.action
}

const half=verify([-50000,50000,0,0])
if (!half.includes('не менее половины') || !half.includes('ниже: 1, выше: 1') ||
    !half.includes('взаимно') || !half.includes('250,00')) throw Error('Ровно половина и встречные ошибки')
const small=verify([0])
if (!small.includes('Малая выборка') || small.includes('не менее половины')) throw Error('Один SKU')
if (!verify([-50000,-50000]).includes('завышен') || !verify([50000,50000]).includes('занижен'))
  throw Error('Направление смещения')
if (verify([0,0,0,0,50000]).includes('не менее половины')) throw Error('Один промах из пяти')
