import type { Econ82 } from './economy82'
import { score87, type Saved87 } from './score87'

const saved:Saved87 = {store:'A',sku:'01',target:'2026-08-01/2026-08-31',pack:2,barcode:'001',
  low:'-100',base:'+300',high:'500'}
const row:Econ82 = {sku:'01',period:saved.target,barcode:'001',pack:2,name:null,qty:1,sales:1000,
  net:700,ads:null,logistics:null,refunds:null,stock:null,refs:['Файл 1'],missing:[],
  unit:500,cogs:500,extra:0,profit:200,commission:null,storage:null,other:null,reason:''}
const score = (profit:number,plan:Saved87=saved) => {
  const result = score87(plan,'A',{...row,profit,net:profit+500})
  if (typeof result === 'string') throw Error(result)
  return result
}
const below = score(200)
if (below.error !== -100n || below.absolute !== 100n || !below.note.includes('−33,33%'))
  throw Error('Ошибка считается от плана, со знаком')
if (!score(-100).inside || !score(500).inside || score(501).inside || score(-101).inside ||
    score(501).error !== 201n) throw Error('Границы включены')
for (const base of ['0','-50']) {
  const zero = score(0,{...saved,base})
  if (zero.error !== -BigInt(base) || zero.note.includes('%')) throw Error('Нулевой факт и неположительная база')
}
for (const change of [{sku:'1'},{period:'2026-07-01/2026-07-31'},{barcode:'1'},{pack:null},
  {pack:1},{profit:null},{profit:1.5},{reason:'Не сверено'}]) {
  if (typeof score87(saved,'A',{...row,...change}) !== 'string') throw Error('Несопоставимый факт')
}
if (typeof score87(saved,'B',row) !== 'string') throw Error('Чужой магазин')
for (const base of ['',' 1','1.5','1e2','0x40','501','-101']) {
  if (typeof score87({...saved,base},'A',row) !== 'string') throw Error('Некорректный прогноз')
}
const big = '9007199254740993123'
if (score(1,{...saved,base:big,high:big}).absolute !== BigInt(big)-1n) throw Error('Точность копеек')
