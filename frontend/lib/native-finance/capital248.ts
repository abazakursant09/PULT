import { classify, optimize } from './assortment'
import type { Entry as Candidate, Supply } from './assortment'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Insight } from './types250'

const min = (a: bigint, b: bigint) => a < b ? a : b
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const ceil = (a: bigint, b: bigint) => (a + b - 1n) / b
const day = (s: string) => {
  const t = Date.parse(s)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? t / 86400000 : NaN
}

function validSupply(d: Supply): boolean {
  return Number.isFinite(day(d.asOf)) && !!d.supplierSku?.trim() &&
    [d.stock, d.reserved, d.incoming, d.limit, d.fixed, d.pack, d.minimum, d.demand,
      d.netUnit, d.revenue].every(count) && d.reserved <= d.stock && d.pack > 0 &&
    Array.isArray(d.series) && d.series.every(count)
}

export function capital248(ctx: Context): Insight[] {
  const result: Insight[] = []
  const hold = (title: string, detail: string, action: string, sku?: string, store?: string) =>
    result.push({ title, detail, action, sku, store, amount: null, status: 'hold' })
  const s = ctx.snapshot
  const budget = s && s.safe !== null && count(s.safe) && s.gap === 0 ? BigInt(s.safe) : null
  if (budget === null) {
    const gap = s?.gap
    hold('Бюджет после резерва', gap != null && count(gap) && gap > 0
      ? 'Дефицит за 90 дней: ' + rub(BigInt(gap)) + '. Новые расходы не планируем.'
      : 'Нет сверенного свободного остатка. Вклад товаров не заменяет деньги на счёте.',
    'Сверьте остаток, резерв, платежи и план закупки в календаре на 90 дней.')
  } else {
    result.push({ title: 'Бюджет после резерва', status: 'model', amount: budget,
      detail: `Предварительный остаток по календарю: ${rub(budget)} после резерва, обязательств на 90 дней и текущего плана. Будущие поступления не учтены.`,
      action: 'Сверьте текущий остаток и обязательства за пределами 90 дней. Это не сумма к выводу.' })
  }

  const candidates: Candidate[] = []
  const seen = new Set<string>()
  const periods = new Set<string>()
  let complete = ctx.entries.length > 0 && ctx.shops.length > 0
  let comparable = complete
  for (const { shop, row, points } of ctx.entries) {
    const { sku, unit, assortment: data } = row.item
    const store = shop.label
    const id = JSON.stringify([shop.id, sku])
    const p = points[points.length - 1]
    const cost = row.cost
    const valid = !seen.has(id) && !!sku.trim() && row.ready && !row.item.direct && !shop.partial &&
      !!p && p.period === shop.periods[1] && p.contribution === row.after &&
      typeof cost === 'bigint' && cost > 0n && p.cost === cost &&
      count(p.qty) && p.qty > 0 && p.refunds === 0
    seen.add(id)
    if (!valid || cost === null) {
      complete = comparable = false
      hold('Отдача и оборот SKU', 'Не подтверждены объём без возвратов, вклад или себестоимость единицы.',
        'Сверьте текущий период, возвраты, повторы SKU и закупочную цену.', sku, store)
      continue
    }
    periods.add(p.period)
    const invested = cost * BigInt(p.qty)
    const perRuble = round(p.contribution * 100n, invested)
    result.push({ title: 'Вклад на рубль себестоимости', sku, store, status: 'fact', amount: perRuble,
      detail: `${p.period}: ${rub(p.contribution)} на ${rub(invested)} за ${p.qty} ед. Это ${rub(perRuble)} на 1 ₽, не чистая прибыль.`,
      action: p.contribution > 0n ? 'Сравните со сроком продажи запаса.' : 'Проверьте цену и затраты до новой закупки.' })

    const [start, end] = p.period.split('/')
    const length = day(end) - day(start) + 1
    if (!data || !count(data.stock) || !Number.isSafeInteger(length) || length <= 0 || data.asOf !== end) {
      comparable = false
      hold('Срок продажи запаса', 'Для оценки нет сопоставимого снимка склада на конец периода.',
        'Укажите остаток, резерв, поставки в пути и условия партии на ' + (end || p.period) + '.', sku, store)
      continue
    }
    const days = ceil(BigInt(data.stock) * BigInt(length), BigInt(p.qty))
    result.push({ title: 'Срок продажи запаса', status: 'model', sku, store, amount: null,
      detail: `На ${end}: ${data.stock} ед. на ${rub(cost * BigInt(data.stock))}. При ${p.qty} продажах за ${length} дн. запас на ${days} дн.`,
      action: 'Сверьте дату выплаты отдельно: срок продажи не равен сроку возврата денег.' })

    const prior = points[points.length - 2]
    if (!validSupply(data) || !prior || !count(prior.qty) || !prior.qty || prior.refunds !== 0 ||
        prior.cost === null || prior.cost <= 0n) {
      comparable = false
      continue
    }
    // Cap demand and unit margin by both observed periods. Never capitalize outcomes.
    const margin = min(p.contribution / BigInt(p.qty), prior.contribution / BigInt(prior.qty))
    const netUnit = Number(min(BigInt(data.netUnit), cost + (margin > 0n ? margin : 0n)))
    candidates.push({ id, shop: shop.id, market: shop.market, sku, unit, cost,
      before: prior.contribution, after: p.contribution,
      data: { ...data, netUnit, demand: Math.min(data.demand, prior.qty, p.qty) } })
  }

  const aligned = periods.size === 1 && new Set(ctx.shops.map(shop => shop.id)).size === ctx.shops.length &&
    ctx.shops.reduce((n, shop) => n + (shop.profitBasis?.length ?? 0), 0) === seen.size &&
    ctx.shops.every(shop => !shop.partial && periods.has(shop.periods[1]) && shop.profitBasis?.length &&
      new Set(shop.profitBasis.map(item => item.sku)).size === shop.profitBasis.length &&
      shop.profitBasis.every(item => seen.has(JSON.stringify([shop.id, item.sku]))))
  const plan = comparable && aligned && budget !== null && budget > 0n
    ? optimize(classify(candidates), budget, 0n) : null
  if (!plan?.plan.size) {
    hold('Выбор между закупками', !budget ? 'Нет подтверждённого свободного бюджета.'
      : !comparable || !aligned ? 'Не все SKU сопоставимы по двум периодам и складскому снимку.'
      : 'Не подтверждена выгодная партия в пределах спроса и лимитов.',
    'Сверьте продажи за два периода, остатки, кратность, минимум и общий лимит поставщика.')
    hold('Повторная закупка', 'Нет рассчитанной партии с положительным вкладом.',
      'Подтвердите стоимость партии и дату фактического возврата денег.')
  } else {
    const selected = candidates.filter(c => plan.plan.has(c.id))
      .map(c => `${c.shop} · ${c.sku}: ${plan.plan.get(c.id)} ед.`)
    result.push({ title: 'Выбор между закупками', status: 'model', amount: plan.spend,
      detail: `${selected.join('; ')}. Затраты ${rub(plan.spend)}, расчётный вклад ${rub(plan.gain)}. Спрос и маржа ограничены двумя периодами.`,
      action: 'Проверьте, что партии ещё не включены в план, и обновите календарь перед оплатой.' })
    const cycles = ceil(plan.spend, plan.gain)
    result.push({ title: 'Повторная закупка', status: 'model', amount: null,
      detail: `Вклад за цикл — ${rub(plan.gain)}. Дополнительная партия — ${rub(plan.spend)}. Минимум циклов без изъятий: ${cycles}.`,
      action: 'Не считайте вклад поступлением. После каждой выплаты сверяйте расходы, налог и новый спрос.' })
  }

  if (budget === null || !complete || !aligned || !s?.period || !periods.has(s.period) ||
      s.net === null || !Number.isSafeInteger(s.net) || s.missing.length) {
    hold('Вывод собственнику', 'Свободные деньги и чистая прибыль за тот же период не подтверждены вместе.',
      'Сверьте календарь, период всех магазинов, постоянные расходы, налог и уже выведенные суммы.')
  } else {
    const remaining = plan?.remaining ?? budget
    // The calendar balance may already reflect withdrawals. Net profit does not.
    const basis = plan?.plan.size ? 'После сценарной закупки' : 'По календарю'
    if(s.withdrawal!=null&&Number.isSafeInteger(s.withdrawal)&&s.withdrawal>=0){
      const upper=BigInt(s.withdrawal)
      const amount=remaining<upper?remaining:upper
      result.push({title:'Вывод собственнику',status:'model',amount,
        detail:basis+' остаётся '+rub(remaining)+'. Лимит с учётом предыдущих изъятий и задержки поступлений: '+rub(upper)+'.',
        action:amount>0n?'Проверьте текущий остаток и ближайшие платежи до вывода.':'Отложите вывод. Сверьте резерв и остаток прибыли.'})
    }else hold('Вывод собственнику',
      `${basis} расчётный остаток — ${rub(remaining)}. Чистый результат за ${s.period} — ${rub(BigInt(s.net))}. Нет данных об уже выведенной части прибыли.`,
      remaining === 0n || s.net <= 0
        ? 'Не планируйте вывод: нет положительного остатка или прибыли за период.'
        : 'Сверьте изъятия из прибыли периода, включая нулевую сумму. Сравните невыведенную прибыль со свободными деньгами. Не вычитайте из остатка уже отражённые операции повторно.')
  }
  return result
}
