import type { Shop82 } from './economy82'
import { needs519 } from './needs519'
import { normalize } from './normalize237'
import { recognize72, route72 } from './route72'

function check(ok:unknown, message:string):asserts ok {
  if (!ok) throw Error(message)
}

const jan = '2024-01-01/2024-01-31', feb = '2024-02-01/2024-02-29'
const periods = [jan,feb]
check(normalize(periods,[]).afterDays === 29,'Високосный февраль')
for (const invalid of ['2024-02-01/2024-02-30','2024-02-29/2024-02-01',jan,'02.2024']) {
  let rejected = false
  try { normalize([jan,invalid],[]) } catch { rejected = true }
  check(rejected,'Принята неверная пара периодов: '+invalid)
}

const row = {sku:'001', period:feb, name:null, barcode:null, pack:null, qty:2, sales:10000,
  net:9000, commission:1000, ads:0, logistics:0, refunds:null, noReturn82:true,
  stock:null, refs:['Файл 1, лист 1, строка 3'], missing:['Остаток']}
const partial = {period:feb,rows:[{sku:'001',realization:'10000',realizationLabel:'100 ₽',missing:['Количество']}]}
const cases = [
  ['wildberries',['Артикул WB','Склад'],'WB:','детализацию отчёта о реализации'],
  ['yandex',['ID магазинов','Номер заказа','Ваш SKU'],'Яндекс Маркет:','выкупленные штуки'],
  ['ozon',['ID начисления','Тип начисления','Дата начисления'],'Ozon:','Сумма итого, руб.'],
] as const

for (const [market,header,title,next] of cases) {
  const evidence = recognize72(market === 'yandex'
    ? [[...header],['721','123','001']]
    : [['ID магазина: 721'],[...header]])
  check(route72([evidence],market,'721').automatic,market+' — совпадение')
  const conflict = route72([evidence],market,'722')
  check(conflict.blocked && !conflict.automatic,market+' — чужой ID')
  const unsupported = recognize72([[title+' отчёт за февраль'],['ID магазина: 721']])
  check(!route72([evidence,unsupported],market,'721').automatic,market+' — одного названия мало')

  const gap = market === 'yandex' ? {...row,qty:null,sales:null,missing:['Выкупленные штуки']}
    : market === 'ozon' ? {...row,net:null,missing:['Итог начислений']} : row
  const previous = {...gap,period:jan}
  const shop:Shop82 = {id:'local-'+market,label:'Тест',market,count:2,revision:'a',
    periods,lines:[],suggestions:{},native81:market === 'wildberries' ? [] : [previous,gap],
    partial:market === 'wildberries' ? partial : null}
  const hint = needs519(shop)
  check(hint && hint.title.startsWith(title) && hint.action.includes(next),market+' — следующий отчёт')
  check(hint.action.includes(feb) && !hint.action.includes(jan) &&
    !/721|722|local-/.test(hint.title+hint.action),market+' — период и идентификаторы')
  check(!needs519({...shop,market:'unknown'}),'Неизвестная площадка')
  const malformed = '02.2024'
  check(!needs519({...shop,periods:[jan,malformed],native81:[{...gap,period:malformed}],
    partial:shop.partial && {...partial,period:malformed}}),'Неоднозначная дата')

  // Повторное чтение снимка, а не добавление третьего периода.
  const replaced = {...shop,revision:'b',native81:[previous,row],partial:null}
  check(needs519(replaced) === null,market+' — старая подсказка после замены')
  check(needs519(shop)?.title === hint.title,market+' — исходный снимок не изменён')
}
