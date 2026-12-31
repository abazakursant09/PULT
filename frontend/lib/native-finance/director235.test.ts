import {profit} from './profit235'
import {advice} from './advice235'
import {calendar,finishCalendar} from './calendar234'
import {localDay} from './control229'
import {runway} from './runway235'
const today=localDay()
const e={calendar:'yes',asof:today,opening:'2000',floor:'300',repeats:JSON.stringify([{id:'a',label:'Аренда',first:today,months:'2',sum:'250'}])}
const c=finishCalendar(calendar(e,[],0,60000),60000)!
const gap=Math.max(...runway(today,c.opening,c.floor,c.events,7).map(r=>r.gap))
const net=profit(150000,40000,20000,true).net
const limited=advice(net,10000,c.owner.safe,gap,c.purchase,100000)
if(net!==90000||limited.take!==60000||limited.retain!==20000)throw Error('Не учтён лимит свободных денег')
if(advice(net,50000,c.owner.safe,gap,c.purchase,100000).take!==40000)throw Error('Не учтено ограничение по прибыли')
if(advice(net,0,c.owner.safe,1,c.purchase,100000).take!==0)throw Error('Дефицит')
if(advice(profit(null,0,0,true).net,0,c.owner.safe,gap,c.purchase,100000).take!==null)throw Error('Нет вклада')

