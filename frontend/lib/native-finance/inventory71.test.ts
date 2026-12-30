import {inventory71} from './inventory71'
import type {PulseShop} from './types'
import type {Insight} from './types250'

const old = '2026-01-01/2026-01-31', current = '2026-02-01/2026-02-28'
const base:PulseShop = {id:'1',label:'Тест',market:'ozon',periods:[old,current],
  count:2,revision:'1',lines:[],suggestions:{}}
const oz = {...base,forms:{[old]:['Начисления Ozon'],[current]:['Начисления Ozon']}}
const wb = {...base,id:'2',market:'wildberries',forms:{
  [old]:['Сводка WB','Детализация WB'],[current]:['Сводка WB','Сводка WB']}}
const ym = {...base,id:'3',market:'yandex',forms:{
  [old]:['Заказы ЯМ','Взаиморасчёты ЯМ'],[current]:['Стоимость услуг ЯМ']}}
const fact:Insight = {store:'1',title:'Доставка',amount:0n,status:'fact',detail:'Тест',action:'Сверить'}
const result = inventory71([oz,wb,ym],[{name:'Из XLSX',rows:[fact,fact,
  {...fact,store:'2',status:'hold'},{...fact,title:'Реклама',status:'model'}]}])
const [a,b,c] = result
if (result.length !== 3 || a.status !== 'fact' || !a.detail.includes('Доставка') ||
    a.detail.includes('Реклама') || a.detail.split('Доставка').length !== 2)
  throw Error('Только подтверждённые показатели без повторов')
if (b.store !== '2' || b.detail.includes('Доставка') || !b.action.includes('Детализация WB') ||
    b.action.includes(old) || !b.action.includes(current)) throw Error('Недостающая форма WB по периоду')
if (!c.action.includes(old + ': Стоимость услуг ЯМ') ||
    !c.action.includes(current + ': Заказы ЯМ, Взаиморасчёты ЯМ')) throw Error('Комплект Яндекс Маркета')
const [unknown] = inventory71([base],[])
if (unknown.status !== 'hold' || !unknown.action.includes('Начисления Ozon') ||
    unknown.action.includes('Добавьте')) throw Error('Нет перечня форм — нужна сверка')
if (inventory71([oz,oz],[])[0].status !== 'hold' || inventory71([],[]).length)
  throw Error('Не объединять неоднозначные магазины')
