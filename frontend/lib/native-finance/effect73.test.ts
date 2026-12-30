import { best72 } from './best72'
import { effect73 } from './effect73'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'
import { value71 } from './value71'

const row = (title:string, amount:bigint, status:Insight['status']='model'):Insight =>
  ({store:'A',sku:title,title,amount,status,detail:'Основание.',action:'Сверьте.'})
const section = (name:string,...rows:Insight[]) => ({name,rows})
const checks = [
  section('Компенсации',row('Остаток',800n,'fact')),
  section('Проверка списаний',row('Списание',400n,'check')),
  section('Потери по товарам',row('Снижение',-900n,'fact')),
]
const original = best72(checks)
const result = effect73(original,checks)
if (result.length !== 3 || result.some((r,i) => r.amount !== original[i].amount ||
    !r.detail.includes('Выгода: не установлена') || !r.detail.includes('Порог окупаемости: неизвестен') ||
    original[i].detail.includes('Выгода:'))) throw Error('Проблема не равна выгоде')
for (const title of ['Цена','Реклама','Поставка','Ассортимент','Экономия']) {
  const sections = [section(title === 'Экономия' ? 'Где сэкономить' : 'Варианты действий',row(title,1n))]
  const [r] = effect73(best72(sections),sections)
  if (!r?.detail.includes('Порог окупаемости: '+rub(1n)) ||
      !r.detail.includes('Расходы исполнения:') || !r.detail.includes('Риск:')) throw Error(title)
  if (effect73([{...r,store:'B',detail:''}],sections)[0].detail.includes(rub(1n)))
    throw Error('Чужой магазин')
}
const cost = 9007199254740993n
const lot = {...row('Товар',cost),pick:{store:'A',sku:'Товар',period:'июль',units:1,cost,spend:cost,gain:101n}}
const plan = Array.from({length:26},()=>section(''))
plan.push(section('Бюджет закупки',lot,lot,row('Итого',cost)))
plan.push(section('Отдача закупки',...value71(plan)))
const [order] = effect73(best72(plan),plan)
if (order?.amount !== 101n || !order.detail.includes('Расходы исполнения: '+rub(cost)) ||
    !order.detail.includes('Порог окупаемости: '+rub(101n))) throw Error('Закупка без двойного счёта')
