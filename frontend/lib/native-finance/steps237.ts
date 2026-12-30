import type { PulseShop } from './types'
import type { Action236, Risk236 } from './types236'

const reviews: [string, number, string, string][] = [
  ['sales', 2, 'Разобрать снижение продаж',
    'Найдите товары с наибольшим падением выручки. Сравните число выкупов и среднюю цену выкупа за оба периода.'],
  ['returns', 5, 'Проверить рост возвратов',
    'Сгруппируйте возвраты по товарам и причинам. По самым крупным позициям сверьте приёмку и компенсации.'],
  ['delivery', 1, 'Проверить расходы на доставку',
    'Разделите прямую и обратную доставку. Сравните число отправлений и стоимость одного отправления за оба периода.'],
  ['ads', 1, 'Проверить расходы на рекламу',
    'Найдите кампании с наибольшим ростом расходов. Сопоставьте затраты и число выкупов по тем же товарам.'],
  ['fee', 1, 'Сверить комиссию',
    'Сравните начисленную комиссию с базой расчёта по товарам. Проверьте ставку по категории и дату её изменения.'],
  ['other', 1, 'Расшифровать прочие расходы',
    'Разбейте удержания по видам услуг. Сверьте крупнейшие списания и их сторно со строками отчёта.'],
]

export function steps(shop: PulseShop, risks: Risk236[]): Action236[] {
  const actions: Action236[] = []
  for (const risk of risks) {
    const key = risk.key.trim()
    const review = reviews.find(([code])=>code===key)
    if (!review || risk.loss <= 0) continue
    if (!Number.isSafeInteger(risk.loss)) throw new Error('Проверьте сумму изменения в копейках.')
    const [,tab, title, first] = review
    actions.push({
      id: JSON.stringify(['steps237', shop.market, shop.id, key]),
      title: `${shop.market} · ${shop.label} · ${title}`,
      detail: `${first} Источник: ${risk.ref}. Сумма показывает изменение показателя, а не ожидаемую экономию или прибыль.`,
      amount: risk.loss,
      tab,
      priority: 1,
    })
  }
  return actions
}
