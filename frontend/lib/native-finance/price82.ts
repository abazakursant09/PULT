import { formatDriverMoney as rub } from './money'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'

const ceil = (n:bigint, d:bigint) => n <= 0n ? 0n : (n+d-1n)/d

export function price82(rows:Econ82[], store:string):Insight[] {
  const latest = new Map<string,Econ82>()
  for (const row of rows) {
    const prior = latest.get(row.sku)
    if (!prior || row.period > prior.period) latest.set(row.sku,row)
  }
  return Array.from(latest.values(), (r):Insight => {
    const scope = {store,sku:r.sku,group:'Разбор',title:'Условия безубыточности',amount:null}
    const refs = [...new Set(r.refs.map(s=>s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    if (r.reason || r.profit === null || r.qty === null || r.qty <= 0)
      return {...scope,status:'hold',detail:r.period+' · '+(r.reason || 'Нет прибыли в расчёте или объёма продаж.')+source,
        action:'Сверьте прибыль и количество проданных единиц за период.'}

    const qty = BigInt(r.qty), profit = BigInt(r.profit)
    const details = [r.period+' · '+qty+' шт. Прибыль за период: '+rub(profit)]
    const steps:string[] = []
    if (r.sales !== null && r.commission !== null && r.commission >= 0 && r.sales > r.commission) {
      const sales = BigInt(r.sales), retained = sales-BigInt(r.commission)
      // Прибыль уже включает комиссию. Меняется только часть прироста продаж после неё.
      const price = ceil(sales*(retained-profit),qty*retained)
      details.push('При прежней доле комиссии ('+rub(BigInt(r.commission))+' из '+rub(sales)+
        ') цена от '+rub(price)+' за штуку')
      steps.push('проверьте спрос при пороговой цене')
    } else details.push('Для порога цены сверьте продажи и комиссию ниже выручки')

    if (r.ads !== null && r.ads >= 0) {
      const limit = BigInt(r.ads)+profit
      if (limit >= 0n) {
        details.push('Лимит рекламы: '+rub(limit)+' за период, до '+rub(limit/qty)+' на штуку')
        steps.push('сверьте лимит рекламной кампании')
      } else details.push('Даже без рекламы останется убыток '+rub(-limit))
    } else details.push('Для лимита рекламы уточните расходы на неё')

    if (profit >= 0n) details.push('Снижать себестоимость для безубыточности не требуется')
    else if (r.unit !== null && r.unit >= 0) {
      const unit = BigInt(r.unit), cut = ceil(-profit,qty)
      if (cut <= unit) {
        details.push('Снижение себестоимости минимум на '+rub(cut)+' за штуку, до '+rub(unit-cut))
        steps.push('обсудите скидку с поставщиком')
      } else details.push('Даже нулевая себестоимость не покроет убыток')
    } else details.push('Для расчёта скидки уточните себестоимость единицы')

    return {...scope,status:steps.length ? 'model' : 'check',
      detail:details.join('. ')+'. Сценарии при прежнем объёме и неизменных остальных расходах.'+source,
      action:steps.length ? 'Не складывайте варианты: '+steps.join(' или ')+'.'
        : 'Сверьте недостающие суммы и проверьте прочие расходы по документам.'}
  })
}
