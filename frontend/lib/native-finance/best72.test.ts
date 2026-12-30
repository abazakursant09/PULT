import { best72 } from './best72'
import { drag70 } from './drag70'
import type { Insight } from './types250'

const row = (sku:string, amount:bigint|null, status:Insight['status'], title:string):Insight =>
  ({store:'A', sku, title, amount, status, action:'Сверьте отчёт.', detail:'За период.'})
const section = (name:string, ...rows:Insight[]) => ({name,rows})
const base = Array.from({length:38}, () => section(''))
const drag = (net:bigint, previous:bigint|null) => section('Потери ассортимента', ...drag70([{
  store:'A', sku:'07', market:'ozon', period:'2026-01-01/2026-01-31', net, previous,
  qty:1, sales:101n, cost:200n, ads:0n, missing:[], past:[],
}]))
const negative = drag(-99n,null)
const only = best72([...base,negative])
if (only.length !== 1 || only[0].amount !== -99n || only[0].status !== 'fact') throw Error('Раздел 38: минус 99')
const decline = best72([...base,drag(1n,100n)])
if (decline[0]?.amount !== -99n || decline[0].status !== 'check') throw Error('Снижение без убытка')
const drop = row('01', -900n, 'fact', 'Вклад снизился')
const price = row('02', 600n, 'model', 'Цена')
const claim = row('03', 700n, 'fact', 'Непокрытый остаток компенсации')
const result = best72([
  section('Варианты действий',price,{...price,sku:'01'}, {...price,sku:'04',amount:1n}),
  section('Потери по товарам',drop), section('Компенсации',claim,claim),
  section('Бюджет закупки',row('05',99999n,'model','Расход')),
  section('Итог собственника',row('06',99999n,'fact','Прибыль')),
])
if (result.length !== 3 || result.map(r=>r.sku).join() !== '01,03,02') throw Error('Приоритет и повторы')
if (result[0].amount !== -900n || result[0].status !== 'check' || drop.status !== 'fact')
  throw Error('Падение не является выгодой')
const supply = section('Варианты действий',row('07',500n,'model','Поставка'))
if (best72([negative,supply])[0]?.amount !== -99n) throw Error('Закупка при минусе в drag70')
const plan = section('Отдача закупки',row('',900n,'model','Затраты и отдача закупки'))
const loss = section('Рейтинг товаров',row('07',-2n,'check','Отрицательный вклад'))
if (best72([supply,plan,loss]).some(r=>r.status === 'model')) throw Error('Минус по SKU блокирует закупку')
if (best72([supply]).length !== 1 || best72([plan])[0]?.amount !== 900n) throw Error('Оценённые варианты')
for (const conflict of [
  section('Согласованность решений',row('07',null,'hold','Закупку и развитие отложить')),
  section('Сверка сумм',row('',1n,'check','Сверка вклада товаров')),
]) {
  const safe = best72([supply,plan,conflict,section('Компенсации',claim)])
  if (safe.length !== 1 || safe[0].sku !== '03') throw Error('При конфликте закупка исключена')
}
if (best72([section('Где сэкономить',{...price,amount:null},{...price,amount:0n},
  {...price,amount:-1n},{...price,status:'hold'})]).length) throw Error('Нет подтверждённой оценки')
