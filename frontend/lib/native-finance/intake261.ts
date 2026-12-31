import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { PulseLine, PulseShop } from './types'
import type { Context, Insight } from './types250'

type IntakeShop = PulseShop & { forms?: Record<string, string[]> }
const required: Record<string, string[]> = {
  wildberries: ['Сводка WB', 'Детализация WB'],
  ozon: ['Начисления Ozon'],
  yandex: ['Заказы ЯМ', 'Взаиморасчёты ЯМ', 'Стоимость услуг ЯМ'],
}

function text(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim()
}

function compare(shop: PulseShop, line: PulseLine, sku?: string): Insight {
  const title = 'Сверка: ' + line.title
  const hold = (detail: string): Insight => ({
    title, status: 'hold', amount: null, sku, detail: detail + ' Источник: ' + line.ref,
    action: 'Сверьте SKU, состав расходов и границы периодов в детализации магазина.',
  })
  const basis = shop.profitBasis
  if (!basis?.length || shop.partial) return hold('Нет полной товарной детализации за оба периода.')
  const seen = new Set<string>()
  const field = line.key === 'delivery' ? 'delivery' : 'ads'
  let before = 0n, after = 0n
  for (const item of basis) {
    if (sku && item.sku !== sku) continue
    if (!text(item.sku) || !text(item.unit) || seen.has(item.sku) || item.direct ||
        item.pair?.length !== 2 || !item.pair.every(p => Number.isSafeInteger(p?.[field]))) {
      return hold('Есть повтор, неполная строка или только прямые начисления.')
    }
    seen.add(item.sku)
    before += BigInt(item.pair[0][field])
    after += BigInt(item.pair[1][field])
  }
  if (!seen.size) return hold('В товарном отчёте не найден точный SKU из источника.')
  if (sku) return {
    title, sku, status: 'check', amount: null,
    detail: `SKU ${sku} указан в источнике: ${line.ref}. Вся реклама товара: ${rub(before)} → ${rub(after)}. Отдельная статья не равна итогу.`,
    action: 'Проверьте в детализации, входит ли эта статья в расходы товара. Не прибавляйте её повторно.',
  }
  const same = before === BigInt(line.before) && after === BigInt(line.after)
  return {
    title, sku, status: 'check', amount: null,
    detail: `По SKU (${seen.size}): ${rub(before)} → ${rub(after)}. ${line.ref}. ` +
      (same ? 'Суммы совпали, но это не доказывает связь отдельных операций.'
        : 'Суммы различаются. Расхождение не означает убыток.'),
    action: 'Сопоставьте исходные строки по идентификаторам операций и проверьте сторно.',
  }
}

export function intake261(ctx: Context): Insight[] {
  const out: Insight[] = []
  for (const shop of ctx.shops as IntakeShop[]) {
    const emit = (row: Insight) => out.push({ ...row, group: 'Разбор', store: shop.id })
    const hold = (detail: string, action: string) =>
      emit({ title: 'Расчёт недоступен', status: 'hold', amount: null, detail, action })
    if (!text(shop.id) || ctx.shops.filter(s => s.id === shop.id).length !== 1) {
      hold('Магазин не определён однозначно.', 'Уберите повтор магазина и проверьте его идентификатор.')
      continue
    }
    for (const period of new Set(shop.periods)) {
      const source = shop.forms?.[period]
      const forms = Array.isArray(source) ? [...new Set(source.filter(text))] : []
      const absent = (required[shop.market] ?? []).filter(name => !forms.includes(name))
      emit({
        title: 'Формы за ' + period, status: forms.length ? 'fact' : 'hold', amount: null,
        detail: forms.length ? 'Отмечены в отчёте: ' + forms.join(', ') + '. Состав строк не проверен.'
          : 'За этот период нет сведений о принятых формах.',
        action: absent.length ? 'Проверьте наличие: ' + absent.join(', ') + '.'
          : 'Сверьте номера документов и период в исходных отчётах.',
      })
    }
    let days
    try {
      days = normalize(shop.periods, [])
    } catch {
      hold('Периоды не сопоставимы.', 'Выберите два непересекающихся периода равной длины или два полных месяца.')
      continue
    }
    const lines = shop.lines.filter(l => l.key === 'delivery' || /^ads:.+/.test(l.key))
    if (!lines.length) {
      hold(shop.sourceNotes?.missing || 'Нет строк доставки или рекламы с суммами за оба периода.',
        'Проверьте детализацию начислений и ссылки на строки расходов. Отсутствие строк не означает ноль.')
    }
    const hasNet = lines.some(l => l.key === 'ads:net')
    for (const line of lines) {
      const detail = line.key.startsWith('ads:') && line.key !== 'ads:net'
      if (detail && hasNet) continue
      if (lines.filter(l => l.key === line.key).length !== 1 || !text(line.ref) ||
          !text(line.title) || ![line.before, line.after].every(n => Number.isSafeInteger(n) && n >= 0)) {
        hold('Повтор или неполная строка: ' + line.key, 'Проверьте исходную ссылку и обе суммы в копейках.')
        continue
      }
      const matched = line.basis?.[0] === 'matched'
      const length = matched ? line.basis[1] : null
      if (matched && (typeof length !== 'number' || !Number.isSafeInteger(length) || length <= 0 ||
          length > Math.min(days.beforeDays, days.afterDays))) {
        hold('Не подтверждена длительность сравнения: ' + line.title, 'Уточните число сопоставленных дней.')
        continue
      }
      const sku = detail && !matched && text(line.basis?.[1]) ? line.basis[1] : undefined
      const before = BigInt(line.before), after = BigInt(line.after)
      const scope = matched ? `Первые ${length} дн. каждого периода` : shop.periods.join(' → ')
      const pct=before>0n?((after-before)*10000n+(after<before?-1n:1n)*(before/2n))/before:null
      const rate=pct===null?'':(' ('+(pct>0n?'+':pct<0n?'−':'')+String((pct<0n?-pct:pct)/100n)+','+String((pct<0n?-pct:pct)%100n).padStart(2,'0')+' %)')
      emit({
        title: line.title, status: 'fact', sku, amount: after,
        detail: `${scope}: ${rub(before)} → ${rub(after)}. Изменение ${rub(after - before, true)}${rate}. ${line.ref}.`,
        action: line.key==='delivery'
          ? 'Сопоставьте число доставок и стоимость одной операции. Отделите обратную доставку. По сумме нельзя судить о тарифе.'
          : 'Сверьте списания и зачёты по кампаниям за оба периода. Для оценки окупаемости нужны связанные выкупы и возвраты.',
      })
      if ((detail && !sku) || (matched && (length !== days.beforeDays || length !== days.afterDays))) {
        emit({ title: 'Сверка: ' + line.title, sku, status: 'hold', amount: null,
          detail: detail ? 'Отдельная рекламная статья не равна всему расходу по SKU.'
            : 'Сумма за часть периода несопоставима с полным товарным отчётом.',
          action: 'Нужны одинаковые даты, состав расходов и ссылки на операции по товарам.' })
      } else {
        emit(compare(shop, line, sku))
      }
    }
    for (const row of shop.partial?.rows ?? []) {
      emit({ title: 'Неполная детализация товара', sku: row.sku, status: 'hold', amount: null,
        detail: `${shop.partial?.period}: ${row.realizationLabel} — ${row.realization}. Это не прибыль.`,
        action: row.missing.join('; ') || 'Сверьте количество выкупов, расходы и себестоимость.' })
    }
  }
  return out
}
