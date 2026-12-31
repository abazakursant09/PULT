import type { Group85 } from './plan85'
import { pilot254 } from './pilot254'
import { formatDriverMoney as rub } from './money'

const old='2026-07-01/2026-07-31', period='2026-08-01/2026-08-31'
const row={sku:'А',period,qty:4,commission:601,refs:['Файл 2, лист 1, строка 5']}
const prior={...row,period:old,qty:2,commission:200,refs:['Файл 1, лист 1, строка 7']}
const g={shop:{id:'М',market:'ozon',periods:[old,period]},current:[row],
  before:new Map([['А',prior]]),duplicate:false} as unknown as Group85
const foreign={...pilot254(g,[])[0],store:'Другой',action:'Чужой черновик'}
const [card]=pilot254(g,Array.from({length:40},()=>[foreign]))
if(card.store!=='М'||card.sku!=='А'||card.amount!==null||card.status!=='check'||
   !card.title.includes('не отправлен')||!card.detail.includes(' Источник: ')||card.action.includes('Чужой'))
  throw Error('Только черновик своего магазина')
for(const part of [old,period,...prior.refs,...row.refs,rub(200n),rub(601n),rub(50n),rub(201n),'сторно'])
  if(!card.action.includes(part))throw Error(part)
for(const patch of [{refs:[]},{refs:prior.refs},{qty:0},{commission:null},{commission:400},{pack:2}])
  if(pilot254({...g,current:[{...g.current[0],...patch}]},[])[0].status!=='hold')
    throw Error('Нет основания для обращения')
if(pilot254({...g,current:[...g.current,...g.current]},[])[0].status!=='hold')throw Error('Повтор SKU')
const line=(n:number)=>({sku:'А',title:'Отдельная строка начислений Ozon',status:'fact',
  detail:'2026-08, строка '+n+': Доставка · −12,34 ₽.',amount:-1234,action:'Сверьте.'})
const sample={...g,shop:{...g.shop,source350:[line(2),line(5)]}} as unknown as Group85
if(!pilot254(sample,[]).some(c=>c.action.includes('ID операций')&&c.action.includes('строка 5')&&
    c.action.includes('строка 2')&&c.action.includes(rub(1234n))&&c.amount===null))
  throw Error('Сверка совпадений без требования выплаты')
