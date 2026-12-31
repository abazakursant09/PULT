import type {Input67} from './input67'
import {rank67} from './rank67'

const base:Input67 = {store:'А',sku:'01',period:'2026-01',net:500n,qty:2,sales:900n,
  cost:200n,ads:null,previous:null,missing:[]}
const rows = rank67([
  {...base,sku:'02',net:null,missing:['Доставка']},
  {...base,sku:'03',net:-5198n},base,
  {...base,sku:'04',net:200n},{...base,sku:'05',net:0n},
  {...base,store:'Б',net:1n},{...base,period:'2026-02',net:1n}
])
if (rows.map(r=>r.sku).join() !== '01,04,05,03,02,01,01' ||
    !rows[0].action.startsWith('Развивать') || !rows[1].action.startsWith('Держать'))
  throw Error('Рейтинг по вкладу после себестоимости')
if (rows[2].amount !== 0n || rows[3].amount !== -5198n ||
    !rows.slice(2,4).every(r=>r.status === 'check' && r.action.startsWith('Проверить')))
  throw Error('Ноль и убыток требуют проверки')
if (rows[4].status !== 'hold' || rows[4].amount !== null || !rows[4].action.includes('Доставка'))
  throw Error('Недостающие данные отдельно')
if (rows[5].store !== 'Б' || !rows.slice(5).every(r=>r.title.startsWith('№1 ')))
  throw Error('Магазины и периоды независимы')
const high = 10n ** 22n
const ties = rank67([{...base,net:high-1n},{...base,sku:'03',net:high},
  {...base,sku:'02',net:high,previous:high+1n}])
if (ties[0].sku !== '02' || ties[0].status !== 'check' || !ties[1].title.startsWith('№1 ') ||
    !ties[2].title.startsWith('№3 ')) throw Error('Равные места, снижение и точность копеек')
if (rank67([base,base]).length !== 1 || rank67([base,{...base,net:2n}])[0].status !== 'hold')
  throw Error('Повтор и конфликт по товару')
