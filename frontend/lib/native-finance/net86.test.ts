import { base86, net86, stress86 } from './net86'
import type { Cycle86 } from './types86'

const lot:Cycle86 = {id:'001',cost:900n,gain:101n,max:4,stock:1,demand:8,days:30,
  lead:0,lag:0,shipping:51n}
if (base86.drop !== 10 || base86.delay !== 0 || stress86.drop !== 25 || stress86.delay !== 7 ||
    net86(lot,base86) !== 101n || net86(lot,stress86) !== 39n)
  throw Error('Стресс: 101 − 11 за доставку − 51 резерва')
const unknown = {...lot,shipping:null}
if (net86(unknown,stress86) !== null || net86(unknown,base86) !== 101n ||
    net86(unknown,{...stress86,freight:0}) !== 50n || net86({...lot,shipping:0n},stress86) !== 50n)
  throw Error('Неизвестная доставка не равна нулевой')
if (net86({...lot,cost:99n,gain:1n,shipping:5n},stress86) !== -5n)
  throw Error('Точные проценты без лишней копейки и отрицательный вклад')
const large = 10n**25n
if (net86({...lot,cost:large,gain:large,shipping:large},stress86) !== 7n*large/10n)
  throw Error('Точность больших сумм')
if (net86(lot,{...stress86,drop:50,delay:10}) !== 39n || net86(lot,base86) !== 101n)
  throw Error('Сроки и спрос не изменяют вклад на единицу')
