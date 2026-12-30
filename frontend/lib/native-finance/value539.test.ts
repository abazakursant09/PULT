import { value539 } from './value539'
import type { Insight } from './types250'

const row:Insight = {store:'А',sku:'001',group:'Цена',title:'Изменить цену',status:'model',
  amount:10000n,detail:'Сценарий. Источник: Файл 1, строка 8',action:'Сверьте цену.'}
const result = value539(row,'25,10','60.5')
if (result.status!=='model' || result.amount!==3540n || result.store!=='А' || result.sku!=='001' ||
    !result.detail.includes('25,10%') || !result.detail.endsWith(' Источник: Файл 1, строка 8') ||
    row.amount!==10000n || value539(result,'25,10','60.5').amount!==null)
  throw Error('Однократное вычитание затрат и сохранение привязки')

const tiny = {...row,amount:3n}
const below = value539(tiny,'0.01','33,33')
if (below.amount!==-1n || !below.detail.includes('33,34%') ||
    value539(tiny,'0,01','33.34%').amount!==0n || value539(tiny,'0','50').amount!==1n)
  throw Error('Округление выгоды вниз и порога вверх')
if (value539(row,'10','0').amount!==-1000n || value539(row,'0','100').amount!==10000n ||
    value539(row,'100','100').amount!==0n || !value539(row,'101','100').action.includes('Даже 100%'))
  throw Error('Нулевая реализация, точный порог и недостижимая окупаемость')
if (value539({...row,amount:10n**22n},'1 000','12,34').amount!==1234n*10n**18n-100000n)
  throw Error('Потеря точности копеек')

for (const status of ['fact','hold','check'] as const) {
  const blocked=value539({...row,status},'0','100')
  if (blocked.status!=='hold'||blocked.amount!==null) throw Error('Факт не прогноз')
}
for (const amount of [null,0n,-1n])
  if (value539({...row,amount},'1','50').amount!==null) throw Error('Нужен положительный сценарий')
for (const [cost,share] of [['','50'],['0',''],['-1','2'],['1.001','50'],['1','100,01'],
  ['0','-1'],['0','1e2'],['0','0.001'],['0','1 0'],['NaN','50']]) {
  const blocked=value539(row,cost,share)
  if (blocked.amount!==null || blocked.status!=='hold') throw Error('Некорректный ввод: '+cost+' / '+share)
}
