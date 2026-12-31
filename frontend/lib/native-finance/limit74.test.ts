import { limit74 } from './limit74'
import { formatDriverMoney as rub } from './money'

function check(text:string, ...parts:string[]) {
  for (const part of parts) if (!text.includes(part)) throw Error(part + ': ' + text)
}

check(limit74(10,2,1000n,400n),'Сценарий','5 из 10 шт.','50,00%', 'Запас: '+rub(600n))
check(limit74(3,1,100n,100n),'1 из 3 шт.','33,33%', 'Запас: '+rub(0n))
check(limit74(10,3,3n,4n),'2 из 10 шт.','20,00%', 'Дефицит: '+rub(1n))
check(limit74(7,7,500n,1n),'7 из 7 шт.','100,00%')
check(limit74(2,1,1n,2n),'0 из 2 шт.','0,00%')
const large = 10n ** 30n
check(limit74(100,1,large*2n-1n,large),'1 из 100 шт.','Запас: '+rub(large-1n))
for (const [sold,returned] of [[0,0],[5,0],[3,4],[2,-1],[1.5,1],[3,1.5],[2**53,2]]) {
  check(limit74(sold,returned,100n,10n),'Порог не рассчитан')
}
for (const [before,loss] of [[0n,1n],[-1n,1n],[1n,0n],[1n,-1n]]) {
  check(limit74(5,1,before,loss),'Порог не рассчитан')
}
