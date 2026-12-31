import {forecast79,predict79} from './forecast79'
import type {Lane79,Plan79,Decision79} from './business79'

const old = {sales:18,days:10,out:2,promo:6,promoDays:2}
const recent = {sales:20,days:9,out:1,promo:5,promoDays:3}
const lane:Lane79 = {store:'А',market:'Озон',sku:'001',product:'Т',stock:10,cost:501,
  net:900,capacity:100,pay:'2026-05-01',history:[old,recent],season:110,pastPlan:0,
  pastActual:0,pastProfit:0,expectedProfit:0,idle:0,exits:[],refs:['Продажи','Продажи','Остатки']}
// 12/6 и 15/5 шт. в день, средняя 8/3, после сезонности ровно 88 шт.
if (predict79(lane) !== 88 || predict79({...lane,season:101}) !== 81 ||
    predict79({...lane,history:[recent,old],season:100}) !== 70)
  throw Error('Веса окон, сезонность и округление только в конце')
if (predict79({...lane,history:[]}) !== null ||
    predict79({...lane,history:[old,{...recent,out:6}]}) !== null)
  throw Error('Без наблюдений нельзя считать нулевой спрос')
const zero = {...old,sales:old.promo}
if (predict79({...lane,history:[zero,zero]}) !== 0) throw Error('Есть дни без продаж')
const huge = {...old,sales:Number.MAX_SAFE_INTEGER,days:Number.MAX_SAFE_INTEGER,out:0,promo:0,promoDays:0}
if (predict79({...lane,history:[huge,huge],season:100}) !== 30) throw Error('Точное деление')

const second = {...lane,store:'Б',market:'Яндекс Маркет',refs:['Акт']}
const plan:Plan79 = {budget:100000,opening:100000,reserve:0,flows:[],pool:{Т:8},lanes:[lane,second]}
const rows:Decision79[] = [{...lane,forecast:88,shared:8,buy:70},{...second,forecast:88,shared:0,buy:78}]
const [total,a,b] = forecast79(plan,rows)
if (total.store !== 'А' || total.amount !== 148n*501n || !total.detail.includes('176 шт.') ||
    a.store !== 'А' || b.store !== 'Б' || a.sku !== '001' || a.amount !== 70n*501n ||
    !a.detail.includes('8 шт.') || !a.detail.includes('70 шт.') ||
    !a.detail.endsWith(' Источник: Продажи; Остатки')) throw Error('План, магазины и ссылки')
if (forecast79(plan,[])[0].amount !== null || forecast79({...plan,lanes:[]},[]).length)
  throw Error('Пустой план не подтверждает закупку')
