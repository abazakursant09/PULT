import {campaign67} from './campaign67'
import type {PulseShop} from './types'
import type {Input67} from './input67'
const sku={sku:'42',retained:2,afterAds:'25,00 ₽',adSpend:'4,00 ₽',refs:['строка 3']}
const proof={id:'test',period:'B',status:'verified',refs:['лист 1'],spend:'4,00 ₽',skus:[sku]}
const shop={id:'test',periods:['A','B'],campaignContribution:[proof]} as unknown as PulseShop
const input:Input67={store:'test',period:'B',sku:'42',net:500n,sales:2900n,ads:400n,previous:null,cost:1000n,qty:2,missing:[]}
if(campaign67(shop,[input])[0].amount!==500n)throw Error('Реклама вычтена повторно')
for(const row of [{...input,store:'other'},{...input,cost:null},{...input,period:'A'}]){
  if(campaign67(shop,[row])[0].amount!==null)throw Error('Не подтверждена цена')
}
proof.spend='4,01 ₽'
if(campaign67(shop,[input])[0].amount!==null)throw Error('Расхождение на копейку')
