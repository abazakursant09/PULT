import {shops,values} from './review290.test'
import {board250,csv250} from './board250'
import {digest} from './home236'
import type {PulseShop} from './types'
const run=(ss:PulseShop[])=>board250(digest(ss,values,null),values,null,null).lines.filter(l=>l.group==='План')
const plan=run(shops)
if(!plan.some(l=>l.title.startsWith('Ассортимент · ')))throw Error('Ассортимент не поступил в кабинет')
if(plan.some(l=>l.amount!==null&&typeof l.amount!=='bigint'||!l.action||!l.detail))throw Error('Неполные выводы')
const mixed=[shops[0],shops[1],{...shops[2],periods:['2026-03-01/2026-03-07','2026-03-08/2026-03-14']}]
const held=run(mixed)
if(!held.some(l=>l.title.startsWith('Деньги · ')&&l.status==='hold'&&l.amount===null))throw Error('Смешаны периоды')
for(const s of shops.slice(0,2)){
 const own=(lines:typeof plan)=>csv250(lines.filter(l=>l.store?.endsWith(' · '+s.label)&&!l.title.startsWith('Основания · ')))
 if(own(plan)!==own(held))throw Error('Чужой период изменил план магазина')
}
if(csv250(run(shops))!==csv250(plan))throw Error('Изменился порядок после повтора')
