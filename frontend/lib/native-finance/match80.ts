import type {Line80, Run80} from './business80'
import type {Insight} from './types250'

function ean13(code:string) {
  if (!/^[0-9]{13}$/.test(code) || code === '0000000000000') return false
  let sum = 0
  for (let i=0; i<13; i++) sum += Number(code[i]) * (i%2 ? 3 : 1)
  return sum%10 === 0
}

const local = (line:Line80) => JSON.stringify([line.store,line.sku])

function inspect(lines:Line80[]) {
  const counts = new Map<string,number>()
  const candidates = new Map<string,Line80[]>()
  const issues = new Map<Line80,string>()
  for (const line of lines) {
    counts.set(local(line),(counts.get(local(line)) ?? 0)+1)
    if (!ean13(line.barcode)) {
      issues.set(line,'Проверьте 13 цифр штрихкода и контрольную цифру.')
      continue
    }
    if (!Number.isSafeInteger(line.pack) || line.pack < 1) {
      issues.set(line,'Укажите число единиц в упаковке.')
      continue
    }
    const key = JSON.stringify([line.barcode,line.pack])
    const group = candidates.get(key) ?? []
    group.push(line)
    candidates.set(key,group)
  }
  const groups:Line80[][] = []
  for (const group of candidates.values()) {
    const markets = new Set(group.map(line=>line.market.trim().toLowerCase()))
    let issue = ''
    if (markets.has('') || group.some(l=>!l.store.trim() || !l.sku.trim()))
      issue = 'Уточните площадку, магазин и SKU.'
    else if (group.some(l=>counts.get(local(l)) !== 1))
      issue = 'Сверьте повтор SKU в одном магазине и оставьте одну карточку.'
    else if (markets.size !== group.length)
      issue = 'На одной площадке несколько карточек с тем же кодом и упаковкой. Сверьте их вручную.'
    else if (markets.size < 2)
      issue = 'Проверьте EAN-13 и размер упаковки на второй площадке.'
    if (issue) for (const line of group) issues.set(line,issue)
    else groups.push(group)
  }
  return {groups,issues}
}

export function matched80(lines:Line80[]):Line80[][] {
  return inspect(lines).groups
}

function source(lines:Line80[]) {
  const refs = [...new Set(lines.flatMap(l=>l.refs).map(s=>s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

export function match80(run:Run80):Insight[] {
  const {groups,issues} = inspect(run.lines)
  const base = {group:'Разбор',amount:null}
  const result:Insight[] = [{
    ...base,status:groups.length ? 'fact' : 'hold',title:'Сопоставление товаров по площадкам',
    detail:'Подтверждено групп: '+groups.length+'. Карточек без пары: '+issues.size+'.',
    action:issues.size || !groups.length ? 'Сверьте штрихкоды и упаковки. Совпадения названий недостаточно.' :
      'Сравните продажи и остатки внутри подтверждённых групп.',
  }]
  for (const group of groups) {
    const {barcode,pack} = group[0]
    result.push({...base,status:'fact',title:'EAN-13 '+barcode+' · '+pack+' шт. в упаковке',
      detail:group.map(l=>l.market+' · '+l.store+' · SKU '+l.sku).join('; ')+'.'+source(group),
      action:'Сравнивайте продажи этих карточек в одинаковых упаковках.'})
  }
  for (const [line,action] of issues) {
    result.push({...base,store:line.store,sku:line.sku,status:'hold',title:'Карточка не сопоставлена',
      detail:line.market+' · SKU '+line.sku+'.'+source([line]),action})
  }
  return result
}
