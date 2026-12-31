import {priority359} from './priority359'
import type {Insight} from './types250'

const sections = Array.from({length:150},()=>({name:'',rows:[] as Insight[]}))
const period = '2024-02-12/2024-02-18'
const hold:Insight = {store:'М',status:'hold',title:'Дополните выгрузку',amount:null,
  detail:period+' · Не все операции подтверждены.',action:'Проверьте XLSX.'}
const fact:Insight = {...hold,status:'fact',amount:900n,title:'Вклад'}
const pick = ()=>priority359(sections,'М')!
sections[131].rows=[hold]
sections[145].rows=[hold]
sections[135].rows=[{...hold,action:'Проверьте XLSX: сводку и детализацию за один период.'}]
if (!pick().row.action.includes('номер отчёта') || !pick().row.action.includes(period) ||
    !pick().row.title.includes('WB')) throw Error('Сверка WB')
sections[135].rows=[{...sections[135].rows[0],store:'Другой'}]
if (pick().row.title.includes('WB')) throw Error('Не угадывать площадку')
sections[145].rows=[{...hold,sku:'001',title:'Нет подтверждённых продаж в штуках',
  action:'Платёж и «Передано в доставку» не доказывают выкуп.'}]
if (!pick().row.action.includes('по заказу и SKU') || pick().row.sku!=='001') throw Error('Выкупы ЯМ')
const ozon = {...sections[145].rows[0],action:'Сверьте «Количество» по SKU в строках продаж, не услуг.'}
sections[145].rows=[ozon]
if (pick().row.action!==ozon.action) throw Error('Сохранить реквизиты начислений Ozon')
sections[131].rows=[fact]
sections[145].rows=[]
sections[143].rows=[{...hold,action:'Укажите налог, постоянные и прочие расходы магазина за период.'}]
if (pick().index!==143 || !pick().row.action.includes('введите 0') || pick().row.amount!==null)
  throw Error('Неизвестные расходы')
sections[143].rows=[fact]
sections[140].rows=[{...fact,status:'check',amount:null,title:'Сверка прогноза вклада',
  detail:'Среднее отклонение −1,00 ₽, средняя абсолютная ошибка 24,75 ₽. Источник: Акт',
  action:'Сравните ещё один месяц.'}]
if (pick().index!==140 || !pick().row.title.includes('24,75') || pick().row.title.includes('1,00'))
  throw Error('Абсолютная ошибка не равна отклонению')
sections[139].rows=[{...fact,sku:'001',amount:16342n,action:'Сверьте продажи. Связь с действием не доказана.'}]
if (pick().index!==139 || !pick().row.title.includes('+163,42') ||
    pick().row.action.split('не доказана').length!==2) throw Error('Подтверждённая динамика Ozon')
