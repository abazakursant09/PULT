import { forecast87, freeze87, pinKey87 } from './forecast87'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'

const periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31', '2026-09-01/2026-09-30']
const markets = ['ozon', 'wildberries', 'yandex']
const memory = new Map<string,string>()
const disk = {
  getItem: (key:string) => memory.get(key) ?? null,
  setItem: (key:string, value:string) => { memory.set(key,value) },
}
function check(ok:boolean, message:string) {
  if (!ok) throw Error(message)
}

// Это подготовленные данные расчёта, не имитация столбцов отчёта площадки.
function sample(market:string, start:number, size:number):Group85 {
  const dates = periods.slice(start,start+2)
  const rows = (period:string) => Array.from({length:size}, (_,i):Econ82 => ({
    sku:String(i+1), period, qty:31, stock:100, unit:5000, cogs:155000, extra:0,
    net:186000, profit:31000, sales:186000, ads:0, logistics:0, storage:0, other:0,
    commission:0, refunds:0, barcode:null, pack:null, name:null, reason:'', missing:[],
    refs:[market+' · '+period+' · строка '+(i+1)],
  }))
  return {shop:{id:market,market,label:market,costScope:'synthetic',periods:dates,
    revision:'test',lines:[],suggestions:{},count:1},duplicate:false,
    before:new Map(rows(dates[0]).map(r=>[r.sku,r])),current:rows(dates[1])}
}

const limited=sample('yandex',0,1)
for (const row of [...limited.before.values(),...limited.current]) {
  row.qty=row.sales=row.cogs=row.profit=null
}
const [blocked]=forecast87([limited],disk)
check(blocked[0].status==='hold' && !blocked[0].draft87 && blocked[0].amount===null,
  'Одного платежа без выкупленных штук недостаточно')
const orphan=sample('ozon',0,1)
orphan.before.clear()
check(forecast87([orphan],disk)[0][0].status==='hold','Нельзя прогнозировать по одному месяцу')

const errors=[[20000,-20000,0,0],[20000],[-20000]]
const prior=markets.map((m,i)=>sample(m,0,errors[i].length))
const next=markets.map((m,i)=>sample(m,1,errors[i].length))
const [drafts]=forecast87(prior,disk)
for (const [i,g] of prior.entries()) {
  check(freeze87(g.shop,drafts,disk)===errors[i].length,'Сохранить только собственные SKU')
  for (const [j,r] of next[i].current.entries()) {
    const card=drafts.find(c=>c.store===g.shop.id && c.sku===r.sku)!
    check(card.draft87?.target===periods[2] && card.amount!==null,'Целевой месяц и база')
    r.profit=Number(card.amount)+errors[i][j]
    r.sales=r.net=r.cogs!+r.profit
  }
}
const key=pinKey87(prior[0].shop,periods[2])
const pinned=disk.getItem(key)
const [,,reports,lines]=forecast87(next,disk)
for (const [i,market] of markets.entries()) {
  const report=reports.find(r=>r.store===market)!
  const local=lines.filter(r=>r.store===market)
  check(report.status==='fact' && report.action.includes('Малая выборка'), 'Полная сверка не означает надёжность')
  check(local.length===errors[i].length && local.every(r=>r.amount===BigInt(errors[i][Number(r.sku)-1]) &&
    r.detail.includes(' Источник: '+market)), 'Ошибка или источник другого магазина')
  if (i===0) {
    check(report.detail.includes('Факт минус план: 0,00') && report.detail.includes('Средняя абсолютная ошибка: 100,00') &&
      report.detail.includes('ниже: 1, выше: 1') && report.action.includes('не менее половины') &&
      report.action.includes('взаимно'), 'Нулевая сумма скрывает два промаха')
  } else check(report.action.includes(i===1?'занижен':'завышен'),'Направление отклонения одного SKU')
}

next[0].before.delete('1')
next[1].before.clear()
const [,,partial,details]=forecast87(next,disk)
check(partial[0].status==='check' && partial[0].title.includes('3 из 4') &&
  partial[0].detail.includes('В диапазоне: 2 из 3') && !partial[0].action.includes('не менее половины'),
  'Исключите неподтверждённый SKU из знаменателя')
check(partial[1].status==='hold' && partial[2].status==='fact','Пропуск не должен влиять на другой магазин')
check(details.filter(r=>r.sku==='1' && r.store!=='yandex').every(r=>r.status==='hold' && r.amount===null) &&
  pinned!==null && disk.getItem(key)===pinned,'Пропуск не равен нулю и не меняет сохранённый прогноз')
