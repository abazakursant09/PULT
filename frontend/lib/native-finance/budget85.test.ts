import {budget85,parse85} from './budget85'

const input = {cash:10000n,payments:3000n,returns:500n,buffer:1500n}
for (const [cash,available,shortage] of [[10000n,5000n,0n],[5000n,0n,0n],[4999n,0n,1n]]) {
  const result = budget85({...input,cash})
  if (result.reserve !== 5000n || result.available !== available || result.shortage !== shortage)
    throw Error('Резерв, остаток и дефицит')
}
for (const key of ['cash','payments','returns','buffer']) {
  let rejected = false
  try { budget85({...input,[key]:-1n}) } catch (error) { rejected = error instanceof RangeError }
  if (!rejected) throw Error('Отрицательная сумма: '+key)
}
const valid = [['0',0n],['0,00',0n],['0.01',1n],['12,3',1230n],[' 1 234,56 ',123456n],
  ['1\u00a0000',100000n],['99\u202f999\u202f999.99',9999999999n],
  ['100 000 000,00',10000000000n],['100000000',10000000000n]] as const
for (const [text,value] of valid)
  if (parse85(text) !== value) throw Error('Сумма в копейках: '+text)
for (const text of ['','  ','-0','+1','01','1e3','1 ₽','1,','1.234',',50','1,2.3','1 23',
  '1  000','1 0000','1234 567','1\t000','1\n000','100000000.01','100 000 001','1000000000'])
  if (parse85(text) !== null) throw Error('Неверная сумма принята: '+text)
