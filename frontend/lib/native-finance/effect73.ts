import type { Saved68 } from './input68'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'
import { value71 } from './value71'

type Section = {name:string; rows:Insight[]}
const risks = new Map([
  ['Цена', 'после изменения цены выкупы могут снизиться'],
  ['Реклама', 'прирост относительно контроля может не повториться'],
  ['Поставка', 'партия может не продаться до оплаты поставщику'],
  ['Ассортимент', 'часть расходов может сохраниться после вывода товара'],
])

function purchaseCost(sections:Section[], gain:bigint):bigint|null {
  const lots = sections.filter(s => s.name === 'Бюджет закупки').flatMap(s => s.rows)
  // Повторяем проверку value71 по выбранным партиям, без итоговых карточек.
  const input:Section[] = []
  input[26] = {name:'Бюджет закупки', rows:lots}
  if (value71(input)[0]?.amount !== gain) return null
  const unique = new Map<string,bigint>()
  for (const line of lots) {
    const {pick} = line as Insight & {pick?:Saved68}
    if (line.status === 'model' && pick) unique.set(JSON.stringify([pick.store,pick.sku]), pick.spend)
  }
  return [...unique.values()].reduce((a,b) => a+b, 0n)
}

export function effect73(rows:Insight[], sections:Section[]):Insight[] {
  return rows.map(r => {
    const source = (name:string) => sections.some(s => s.name === name && s.rows.some(x =>
      x.store === r.store && x.sku === r.sku && x.title === r.title &&
      x.status === r.status && x.amount === r.amount))
    const plan = r.title === 'Затраты и отдача закупки' && source('Отдача закупки')
    const option = risks.has(r.title) && source('Варианты действий')
    const gain = r.status === 'model' && r.amount !== null && r.amount > 0n &&
      (plan || option || source('Где сэкономить')) ? r.amount : null
    let benefit = 'не установлена. Сумма проверки не означает экономию'
    let cost = 'неизвестны'
    let risk = 'проверка может не выявить устранимых потерь'
    let threshold = 'неизвестен до оценки выгоды'
    if (gain !== null) {
      benefit = 'по сценарию ' + rub(gain) + ', не гарантия'
      threshold = rub(gain) + ' дополнительных расходов обнулят эффект'
      risk = 'экономия может оказаться ниже расчёта'
      if (plan) {
        const spend = purchaseCost(sections,gain)
        cost = spend === null ? 'сверьте бюджет партий; дополнительные расходы неизвестны'
          : rub(spend) + ' на товар уже учтены; дополнительные расходы неизвестны'
        risk = 'спрос может не повториться, деньги останутся в запасах'
      } else if (option) {
        risk = risks.get(r.title)!
        if (r.title === 'Реклама') cost = 'затраты теста уже учтены; новые неизвестны'
        if (r.title === 'Поставка') cost = 'фиксированные расходы учтены; дополнительные неизвестны'
        if (r.title === 'Ассортимент') cost = 'стоимость вывода товара неизвестна'
      }
    } else if (source('Компенсации')) {
      benefit = 'не установлена. Остаток не равен выплате'
      risk = 'площадка может не подтвердить компенсацию'
    } else if (source('Проверка списаний')) {
      risk = 'списание может оказаться обоснованным'
    }
    const [body,...refs]=r.detail.split(' Источник: ')
    const detail = body + '\nВыгода: ' + benefit + '.\nРасходы исполнения: ' + cost +
      '.\nРиск: ' + risk + '.\nПорог окупаемости: ' + threshold + '.' +
      (refs.length?' Источник: '+refs.join(' Источник: '):'')
    return {...r, detail}
  })
}
