import type { Action80, Run80 } from './business80'
import { choose80, mix80 } from './mix80'
import { formatDriverMoney as rub } from './money'

const option = (id:string,kind:string,cost:number,gain:number,units=0,source=''):Action80 =>
  ({id,kind,store:'М1',sku:'01',warehouse:'Склад',qty:5,cost,gain,units,source,refs:['План',id]})
const run:Run80 = {lines:[],facts:[],selected:[],budget:100,available:3,actions:[
  option('A','Закупка',100,100),option('B','Закупка',60,70),option('C','Реклама',35,40),
  option('D','Перемещение',0,15,2,'лот'),option('E','Распродажа',0,14,1,'лот'),
  option('F','Распродажа',0,10,1),option('G','Реклама',0,0),option('H','Реклама',0,-10),
]}
const ids = (r:Run80) => choose80(r).map(a=>a.id).join('')
if (ids(run) !== 'BCDF') throw Error('Комбинация выгоднее крупной закупки, альтернативы исключены')
if (ids({...run,budget:0,available:2}) !== 'EF') throw Error('Общий запас ограничен')
const [summary,b,...rest] = mix80(run)
if (summary.store !== undefined || summary.amount !== 135n ||
    !summary.detail.includes('Остаток бюджета: '+rub(5n)) || rest.length !== 3 ||
    b.store !== 'М1' || b.sku !== '01' || b.amount !== 70n || !b.detail.endsWith(' Источник: План; B'))
  throw Error('Итог, остаток, источники и эффект без повторного вычета расходов')
const tie = [option('X','Реклама',20,50),{...option('Y','Закупка',10,50),store:'М2'}]
if (ids({...run,budget:20,actions:tie}) !== 'Y') throw Error('При равенстве дешевле')
if (ids({...run,actions:tie.map(a=>({...a,source:'общий'}))}) !== 'Y')
  throw Error('Один источник в разных магазинах')
const huge = Number.MAX_SAFE_INTEGER
const batch = Array.from({length:16},(_,i)=>option(String(i),'Реклама',0,huge))
if (mix80({...run,actions:batch})[0].amount !== 16n*BigInt(huge)) throw Error('Точность на 16 вариантах')
if (run.selected.length || run.actions[0].id !== 'A' || ids({...run,budget:0,available:0}) !== '')
  throw Error('Вход не изменён, невыгодные действия пропущены')
