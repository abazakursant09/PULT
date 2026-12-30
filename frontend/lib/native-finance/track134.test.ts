import { track134 } from './track134'
import type { Group85 } from './plan85'
import { formatDriverMoney as rub } from './money'

const sku='001', old='2026-01-01/2026-01-31', period='2026-02-01/2026-02-28'
const row={sku,period,qty:4,commission:600,refs:['Отчёт 2']}
const line=(n:number)=>({sku,title:'Отдельная строка начислений Ozon',status:'fact',
  detail:'2026-02, строка '+n+': Доставка · −12,34 ₽.',amount:-1234,action:'Сверьте.'})
const loss={case:'Д1',sku,label:'Недостача',status:'open',reason:'Акт',loss:900,paid:650,
  outstanding:250,refs:['Акт 3','Платёж 4']}
function sample(items=[loss],source350=[line(2),line(5)]):Group85 {
  return {shop:{id:'А',market:'ozon',periods:[old,period],source350,losses218:{items}},
    current:[row],before:new Map([[sku,{...row,period:old,qty:2,commission:200,refs:['Отчёт 1']}]]),
    duplicate:false} as unknown as Group85
}
const run=(g:Group85)=>track134([g],null,{},[[],[],[],[],[],[]])
const cards=run(sample())
if (cards[0].amount!==250n || cards[0].status!=='fact' || !cards[0].detail.includes(rub(650n)) ||
    !cards[0].action.includes('Д1')) throw Error('Остаток и выплата по одному случаю')
if (!cards.some(r=>r.detail.includes(rub(50n)) && r.action.includes('Отчёт 2') && r.amount===null))
  throw Error('Сравнение на штуку')
if (!cards.some(r=>r.title.includes('повтор') && r.amount===null && r.action.includes('строка 5') &&
    r.action.includes(rub(1234n)))) throw Error('Повтор только по отдельным строкам')
if (cards.some(r=>r.sku!==sku || r.store!=='А' || !r.detail.includes(' Источник: ') ||
    !r.action.includes('не отправлен'))) throw Error('Основание и черновик')
for (const items of [[loss,loss],[{...loss,case:''}],[{...loss,paid:500}],[{...loss,refs:[]}]]) {
  if (run(sample(items,[line(2),line(2)])).some(r=>r.amount!==null || r.title==='Возможный повтор списания'))
    throw Error('Повтор выгрузки, конфликт или нет связи')
}
const closed=run(sample([{...loss,status:'closed',paid:900,outstanding:0}],[]))
if (!closed.some(r=>r.title.includes('закрыта') && r.amount===null)) throw Error('Выплачено полностью')
if (track134([sample()],null,{},[cards]).some(r=>r.amount!==null)) throw Error('Повтор суммы из первого блока')
if (run({...sample(),duplicate:true}).some(r=>r.status!=='hold')) throw Error('Повтор SKU')
