import type {PulseShop} from './types'
import type {Insight} from './types250'

type Section = {name:string;rows:Insight[]}
type Shop = PulseShop & {forms?:Record<string,string[]>}

const reports = new Map([
  ['wildberries',['Сводка WB','Детализация WB']],
  ['ozon',['Начисления Ozon']],
  ['yandex',['Заказы ЯМ','Взаиморасчёты ЯМ','Стоимость услуг ЯМ']],
])
const markets = new Map([['wildberries','Wildberries'],['ozon','Ozon'],['yandex','Яндекс Маркет']])

export function inventory71(shops:PulseShop[], sections:Section[]):Insight[] {
  const facts = new Map<string,Set<string>>()
  const seen = new Set<string>(), duplicates = new Set<string>()
  for (const {id} of shops) {
    if (seen.has(id)) duplicates.add(id)
    seen.add(id)
  }
  for (const {name,rows} of sections) {
    if (!['Из XLSX','Остатки и продажи','Экономика SKU','Расчёт по товару','Рейтинг товаров'].includes(name)) continue
    for (const row of rows) {
      if (!row.store || row.status !== 'fact') continue
      const label = name === 'Из XLSX' ? row.title.split(' · ')[0] : name
      if (!facts.has(row.store)) facts.set(row.store,new Set())
      facts.get(row.store)!.add(label)
    }
  }
  const out:Insight[] = []
  for (const shop of shops as Shop[]) {
    const store = shop.id
    if (!seen.delete(store)) continue
    const title = (markets.get(shop.market) ?? shop.market) + ' · ' + (shop.label || store)
    const base = {title,store,group:'Разбор',amount:null}
    if (!store.trim() || duplicates.has(store)) {
      out.push({...base,status:'hold',detail:'Магазин не определён однозначно.',
        action:'Сверьте ID магазина и уберите повтор.'})
      continue
    }
    const required = reports.get(shop.market) ?? []
    const periods = [...new Set(shop.periods.filter(p=>p.trim()))]
    const detail:string[] = [], actions:string[] = []
    let available = false
    for (const period of periods) {
      const source = shop.forms?.[period]
      const forms = new Set(Array.isArray(source) ? source.filter(s=>s.trim()) : [])
      const missing = required.filter(doc=>!forms.has(doc))
      if (forms.size) available = true
      detail.push(period + ': ' + (forms.size ? [...forms].join(', ') : 'формы не подтверждены'))
      if (missing.length) actions.push((Array.isArray(source) ? 'Добавьте' : 'Сверьте') +
        ' за ' + period + ': ' + missing.join(', ') + '.')
    }
    const ready = facts.get(store)
    if (ready?.size) detail.push('Доступно: ' + [...ready].join(', '))
    if (!periods.length) actions.push('Укажите период выгрузки' +
      (required.length ? ' для форм: ' + required.join(', ') : '') + '.')
    if (!required.length) actions.push('Уточните площадку и состав отчётов.')
    if (periods.length === 1 && required.length)
      actions.push('Для сравнения добавьте за предыдущий сопоставимый период: ' + required.join(', ') + '.')
    out.push({...base,status:!available && !ready?.size ? 'hold' : actions.length ? 'check' : 'fact',
      detail:detail.join('. ') || 'Нет подтверждённых периодов XLSX.',
      action:actions.join(' ') || 'Основные формы есть. Сверьте охват SKU и суммы по отчётам.'})
  }
  return out
}
