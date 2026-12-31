import type { Shop82 } from './economy82'
import { fingerprint469 } from './expenses469'
import { key239 } from './pilot239'

const old='2026-07-01/2026-07-31', period='2026-08-01/2026-08-31'
const a={sku:'001',period,barcode:'01',pack:1,name:'А',qty:2,sales:500,net:400,
  commission:50,ads:10,logistics:40,storage:null,other:null,refunds:0,stock:3,
  refs:['Файл 1, строка 4'],missing:[],noReturn82:true}
const b={...a,sku:'002',net:300}
const prior={...a,period:old}
const shop:Shop82={id:'М',costScope:'user1',label:'Тест',market:'ozon',revision:'1',count:3,
  periods:[old,period],lines:[],suggestions:{},native81:[b,prior,a]}
const id=fingerprint469(shop)
const changed=(patch:Partial<Shop82>)=>fingerprint469({...shop,...patch})!==id
if(!id || changed({revision:'2',native81:[{...a,refs:['Файл 2, строка 8']},b,{...prior,net:1}]}) ||
   shop.native81![0]!==b) throw Error('Перестановка и адреса строк не меняют экономику месяца')
const corrected={...shop,native81:[{...a,net:399},{...b,net:301}]}
if(key239(corrected)!==key239(shop)||fingerprint469(corrected)===id)
  throw Error('Исправление внутри периода при прежнем итоге')
for(const patch of [{qty:3},{sales:0},{net:null},{commission:51},{logistics:39},{storage:0},
  {other:0},{ads:0},{refunds:1},{noReturn82:false},{barcode:'1'},{pack:2},{sku:'1'},
  {returnFees83:1},{returnCount83:1}])
  if(!changed({native81:[b,{...a,...patch}]})) throw Error('Не замечено изменение '+JSON.stringify(patch))
if(!changed({native81:[a]})||!changed({native81:[a,b,b]})||!changed({id:'Д'})||
   !changed({market:'yandex'})||!changed({costScope:'user2'})||!changed({periods:[old,old]}))
  throw Error('Состав, магазин, пользователь и период должны различаться')
