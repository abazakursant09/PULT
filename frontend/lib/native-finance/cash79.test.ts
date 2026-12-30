import type { Decision79, Plan79 } from './business79'
import { cash79, safe79 } from './cash79'
import { formatDriverMoney as rub } from './money'

const day = '2026-05-02'
const a:Decision79 = {
  store:'А',market:'Озон',sku:'01',product:'Т',stock:1,cost:101,net:300,capacity:2,pay:day,
  history:[],season:100,pastPlan:0,pastActual:0,pastProfit:0,expectedProfit:0,idle:0,exits:[],
  refs:['Акт А'],forecast:6,shared:1,buy:2,
}
const b = {...a,store:'Б',market:'Маркет',cost:50,forecast:3,buy:1,refs:['Акт Б']}
const rows = [a,b]
const plan:Plan79 = {opening:300,reserve:100,budget:500,lanes:rows,pool:{Т:2},flows:[
  {day:'2026-05-03',amount:900},{day,amount:-100},{day,amount:152},
]}
if (!safe79(plan,rows)) throw Error('Сначала все движения дня, затем закупки. Равенство резерву допустимо')
const [summary,one,two] = cash79(plan,rows)
if (summary.store !== 'А' || summary.amount !== 100n || summary.status !== 'model' ||
    !summary.detail.includes(rub(-102n)) || !summary.detail.includes(rub(202n)) ||
    !summary.detail.endsWith(' Источник: Акт А; Акт Б')) throw Error('Сравнение с полной потребностью')
if (one.amount !== 202n || two.store !== 'Б' || two.amount !== 50n ||
    !two.detail.includes(rub(100n)) || !one.detail.endsWith(' Источник: Акт А'))
  throw Error('Оплаты по магазинам и общий остаток')
const short = {...plan,opening:299}
if (safe79(short,rows) || cash79(short,rows)[0].amount !== 99n ||
    !cash79(short,rows)[0].detail.includes('Первый разрыв: '+day)) throw Error('Поздний приход не закрывает ранний разрыв')
if (safe79({...plan,opening:99,flows:[{day,amount:500}]},[])) throw Error('Проверка стартового остатка')
if (safe79({...plan,flows:[]},rows)) throw Error('Оплата без других движений')
if (safe79({...plan,flows:[{day,amount:-201}]},[])) throw Error('День без закупок')
if (!safe79({...plan,budget:0,opening:100,flows:[]},[])) throw Error('Нет движений')
const big = Number.MAX_SAFE_INTEGER
if (safe79({...plan,opening:big,reserve:0,flows:[{day,amount:2},{day,amount:-big},{day,amount:-3}]},[]))
  throw Error('Промежуточные суммы должны быть точными')
