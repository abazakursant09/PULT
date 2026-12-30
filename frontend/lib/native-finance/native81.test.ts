import {native81,type Row81} from './native81'
const a:Row81={period:'2026-09-01/2026-09-30',sku:'a',qty:1,sales:100,net:80,stock:null,ads:0,
  logistics:20,refunds:0,barcode:'4006381333931',pack:1,name:null,refs:['A'],missing:[]}
const b={...a,period:'2026-10-01/2026-10-31',net:70,logistics:30}
function test(row:Row81){
 return native81([{id:'m',periods:[a.period,b.period],native81:[a,row]} as unknown as Parameters<typeof native81>[0][number]])
}
if(test(b)[2].rows[0].status!=='fact'||test(b)[3].rows[0].amount!==-10n)throw Error('unchanged price')
for(const changed of [{...b,pack:2},{...b,barcode:'1234567890128'}]){
 if(test(changed)[3].rows[0].amount!==null)throw Error('changed identity')
}
