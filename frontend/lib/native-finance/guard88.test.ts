import { cap88, guard88 } from './guard88'
import { formatDriverMoney as rub } from './money'

const errors = [200n,-201n,-100n]
if (cap88(101,10,2,errors,1000n) !== 5 || cap88(101,10,2,[1n,2n,3n],1000n) !== 8)
  throw Error('Лимит целых единиц после вычета остатка')
if (cap88(101,10,7,errors,1000n) !== 0 || cap88(101,10,0,errors,100n) !== 0 ||
    cap88(101,10,0,errors.slice(1),100n) !== null || cap88(null,10,0,errors,100n) !== null ||
    cap88(101,10,null,errors,100n) !== null) throw Error('Не путать нулевой лимит и отсутствие оценки')
function check(text:string, qty:number, spend:bigint) {
  if (!text.includes('Лимит закупки: '+qty+' шт. на '+rub(spend)) || !text.includes('не бюджет'))
    throw Error(text)
}
check(guard88(101,10,2,errors,1000n),5,505n)
check(guard88(101,10,2,[100n,1n,2n],1000n),8,808n)
check(guard88(101,10,7,errors,1000n),0,0n)
check(guard88(101,10,0,errors,201n),0,0n)
check(guard88(101,10,0,errors,100n),0,0n)
check(guard88(Number.MAX_SAFE_INTEGER,10,0,[0n,0n,0n],10n**30n),10,BigInt(Number.MAX_SAFE_INTEGER)*10n)
for (const text of [guard88(null,10,2,errors,1000n),guard88(101,10,null,errors,1000n),
  guard88(101,10,2,[],1000n),guard88(101,10,2,[-1n],1000n),guard88(101,10,2,errors,0n),
  guard88(101,1.5,2,errors,1000n),guard88(0,10,2,errors,1000n)]) {
  if (!text.startsWith('Закупка отложена')) throw Error(text)
}
if (errors[0] !== 200n) throw Error('История не должна меняться')
