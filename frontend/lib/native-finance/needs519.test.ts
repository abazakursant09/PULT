import type { Shop82 } from './economy82'
import { needs519 } from './needs519'

const old = '2026-06-01/2026-06-30', period = '2026-07-01/2026-07-31'
const row = { sku:'001', period, barcode:null, pack:null, name:null, qty:0, sales:0,
  net:0, ads:0, logistics:0, commission:0, refunds:null, noReturn82:true, stock:null,
  refs:['Файл 1, лист 1, строка 2'], missing:['Остаток'] }
const shop:Shop82 = { id:'a', label:'Тест', market:'ozon', count:1, revision:'1',
  periods:[old,period], lines:[], suggestions:{}, native81:[row] }

function expect(s:Shop82, ...parts:string[]) {
  const result = needs519(s)
  if (!parts.length ? result !== null : !result || parts.some(p => !(result.title+' '+result.action).includes(p)))
    throw Error(JSON.stringify({result,parts}))
}
expect(shop)
expect({...shop,native81:[{...row,net:null,sales:null}]},period,'Сумма итого, руб.','продаж','начислен')
expect({...shop,native81:[{...row,period:old,net:null},row]})
const ym = {...shop,market:'yandex'}
expect(ym)
expect({...ym,native81:[{...row,qty:null}]},period,'выкуп','заказ','SKU')
const wb = {...shop,market:'wildberries'}
expect(wb)
expect({...wb,partial:{period,rows:[]}})
const partial = {period,rows:[{sku:'001',realization:'10',realizationLabel:'10 ₽',missing:['Количество']}]}
expect({...wb,partial},period,'детализац','номер','сводк')
expect({...wb,partial:{...partial,period:old}})
expect({...shop,market:'unknown',native81:[{...row,net:null}]})
