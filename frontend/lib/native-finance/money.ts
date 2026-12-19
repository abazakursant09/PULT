const zero=BigInt(0)
const abs=(n:bigint)=>n<zero?-n:n
const rub=new Intl.NumberFormat('ru-RU')

export function formatDriverMoney(value:string|bigint, signed=false) {
  const n=BigInt(value), a=abs(n), hundred=BigInt(100)
  return `${n<zero?'−':signed&&n>zero?'+':''}${rub.format(a/hundred)},${String(a%hundred).padStart(2,'0')} ₽`
}

export const roundDriverDivision=(n:bigint,d:bigint)=> (n<zero?-BigInt(1):BigInt(1))*((abs(n)*BigInt(2)+d)/(BigInt(2)*d))

export function skuMoneyCents(value:string|null|undefined):bigint|null {
  const text=(value??'').replace(/[ \u00a0\u202f]/g,'').replace('−','-')
  const match=/^([+-]?)(\d{1,15}),(\d{2})₽$/.exec(text)
  return match ? BigInt(match[1]+match[2]+match[3]) : null
}

export function skuUnitPrice(value:string):bigint|null {
  const match=/^(\d{1,12})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  return match ? BigInt(match[1]+(match[2]??'').padEnd(2,'0')) : null
}
