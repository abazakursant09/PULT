export type Budget85 = {cash:bigint;payments:bigint;returns:bigint;buffer:bigint}

export function budget85(b:Budget85):{reserve:bigint;available:bigint;shortage:bigint} {
  const {cash,payments,returns,buffer} = b
  if ([cash,payments,returns,buffer].some(value=>value < 0n))
    throw new RangeError('Суммы бюджета не могут быть отрицательными.')
  const reserve = payments + returns + buffer
  const balance = cash - reserve
  return {reserve,available:balance > 0n ? balance : 0n,shortage:balance < 0n ? -balance : 0n}
}

export function parse85(s:string):bigint|null {
  const text = s.replace(/^[ \u00a0\u202f]+|[ \u00a0\u202f]+$/g,'')
  const match = /^(0|[1-9]\d{0,8}|[1-9]\d{0,2}(?:[ \u00a0\u202f]\d{3}){1,2})(?:[.,](\d{1,2}))?$/.exec(text)
  if (!match) return null
  const rubles = BigInt(match[1].replace(/[ \u00a0\u202f]/g,''))
  const cents = rubles*100n + BigInt((match[2] ?? '').padEnd(2,'0'))
  return cents <= 10_000_000_000n ? cents : null
}
