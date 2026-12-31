import type { Econ82 } from './economy82'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Insight } from './types250'

function margin(profit:bigint, sales:bigint) {
  const bp = round(profit*10000n,sales)
  const abs = bp < 0n ? -bp : bp
  return (bp < 0n ? '−' : '') + String(abs/100n) + ',' + String(abs%100n).padStart(2,'0') + '%'
}

export function range83(rows:Econ82[], store:string):Insight[] {
  const periods = [...new Set(rows.map(r=>r.period))].sort().reverse()
  const [current,previous] = periods
  const groups = new Map<string,Econ82[]>()
  for (const r of rows) {
    if (r.period !== current && r.period !== previous) continue
    const items = groups.get(r.sku)
    if (items) items.push(r)
    else groups.set(r.sku,[r])
  }
  const result:Insight[] = []
  for (const [sku,items] of groups) {
    const now = items.find(r=>r.period === current)
    if (!now) continue
    const prior = items.find(r=>r.period === previous)
    const scope = {store,sku,group:'Разбор',amount:null}
    const refs = [...new Set(items.flatMap(r=>r.refs).map(s=>s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const hold = (action:string) => result.push({...scope,status:'hold',title:'Оценка ассортимента отложена',
      detail:current+' · Недостаточно сопоставимых данных по SKU.'+source,action})
    if (!prior || items.length !== 2 || previous.slice(-10) >= current.slice(0,10)) {
      hold('Сверьте две непересекающиеся выгрузки: нужна одна строка товара за каждый период.')
      continue
    }
    if (now.pack!==prior.pack || now.barcode!==prior.barcode) {
      hold('Сверьте штрихкод и упаковку. Нельзя сравнивать разные варианты товара.')
      continue
    }
    if (now.reason || prior.reason || items.some(r=>!Number.isSafeInteger(r.profit) ||
        !r.refs.some(s=>s.trim()) || !Number.isSafeInteger(r.sales) || r.sales! <= 0 ||
        !Number.isSafeInteger(r.qty) || r.qty! <= 0)) {
      hold(now.reason || prior.reason || 'Сверьте вклад, продажи и наличие товара в обоих периодах. Без продаж маржа неизвестна.')
      continue
    }
    if (now.stock === null || !Number.isSafeInteger(now.stock) || now.stock < 0) {
      hold('Вклад: '+rub(BigInt(prior.profit!))+' → '+rub(BigInt(now.profit!))+'. Для решения о закупке или распродаже добавьте остатки по SKU на конец периода, включая явный ноль.')
      continue
    }
    const a = BigInt(prior.profit!), b = BigInt(now.profit!)
    const x = BigInt(prior.sales!), y = BigInt(now.sales!)
    const detail = previous+' → '+current+'. Вклад: '+rub(a)+' → '+rub(b)+
      '. Маржа: '+margin(a,x)+' → '+margin(b,y)+'. Продано: '+prior.qty+' → '+now.qty+
      ' шт. Остаток: '+now.stock+' шт.'+source
    const card = (title:string,action:string) => result.push({...scope,status:'check',title,detail,action})
    if (a < 0n && b < 0n) {
      if (now.stock > 0) card('Рассмотреть распродажу',
        'Сравните возврат денег после скидки и комиссии с затратами на хранение. Скидка может увеличить убыток.')
      else card('Проверить вывод из ассортимента',
        'До повторной закупки проверьте причины двух убытков и возможность пересмотра условий. Нулевой остаток не доказывает отсутствие спроса.')
    } else if (a > 0n && b > 0n && b*x >= a*y) {
      card('Рассмотреть развитие товара',now.stock === 0
        ? 'Проверьте сроки пополнения и спрос в дни наличия перед пробной закупкой.'
        : 'Проверьте спрос на текущем остатке и запас маржи после налогов перед расширением.')
    } else card('Проверить, что исправить',
      b*x < a*y ? 'Маржа снизилась. Сравните цену, себестоимость и удержания на штуку.'
        : 'Проверьте, повторится ли положительный вклад при текущей цене и расходах.')
  }
  return result
}
