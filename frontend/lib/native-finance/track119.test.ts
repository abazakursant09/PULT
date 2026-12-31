import {track119} from './track119'
import type {Group85} from './plan85'
import type {Econ82} from './economy82'
import {formatDriverMoney as rub} from './money'

const old:Econ82 = {sku:'001',period:'2026-01-01/2026-01-10',qty:10,sales:9000,commission:1800,
  net:7100,unit:600,cogs:6000,profit:1100,extra:0,stock:20,refs:['Акт 1'],missing:[],reason:'',
  barcode:null,pack:null,name:null,ads:null,logistics:null,storage:null,other:null,refunds:null}
const now = {...old,period:'2026-02-01/2026-02-20',sales:10000,commission:2000,
  profit:1800,net:7800,refs:['Акт 2']}
const group:Group85 = {shop:{id:'М1',market:'ozon',label:'Тест',revision:'r',count:2,
  periods:[old.period,now.period],suggestions:{},lines:[]},current:[now],before:new Map([[old.sku,old]]),duplicate:false}
const run = (g:Group85)=>track119([g],null,{},[])
const [fact,model] = run(group)
if (fact.status!=='fact' || fact.store!=='М1' || fact.sku!=='001' || !fact.detail.includes(rub(-20n,true)) ||
    !fact.action.includes('Приостановите')) throw Error('Снижение вклада в день при росте суммы')
if (model.status!=='model' || model.amount!==null || !model.action.includes('Откатите') ||
    !model.detail.endsWith(' Источник: Акт 1; Акт 2')) throw Error('Сценарии и откат')
for (const s of ['−5%','+5%','20,00%','скидку продавца','компенсацию','спаде 10%'])
  if (!model.detail.includes(s)) throw Error(s)
const withOld = (patch:Partial<Econ82>)=>({...group,before:new Map([[old.sku,{...old,...patch}]])})
const better = withOld({profit:500})
if (!run(better)[0].action.includes('Проверьте +5%')) throw Error('Устойчивый вариант')
if (!run(withOld({profit:500,commission:3600}))[0].action.includes('Сохраните'))
  throw Error('Вторая доля комиссии меняет решение')
if (!track119([better],null,{},[[{...fact,status:'check'}]])[0].action.includes('закройте проверку'))
  throw Error('Открытый риск SKU')
for (const g of [withOld({pack:2}),withOld({refs:[]}),withOld({commission:null}),
  {...group,duplicate:true},{...group,before:new Map()},{...group,current:[now,now]}])
  if (run(g).some(card=>card.status==='model') || !run(g).some(card=>card.status==='hold'))
    throw Error('Модель без подтверждения')
if (track119([group,group],null,{},[]).length!==1 || run({...group,current:[]})[0].status!=='hold')
  throw Error('Повтор или пустой магазин')
