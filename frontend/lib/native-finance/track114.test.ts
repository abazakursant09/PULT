import { track114 } from './track114'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'

const periods=['2026-01-01/2026-01-07','2026-01-08/2026-01-14','2026-01-15/2026-01-21']
function row(sku:string,profit:number,qty=20,period=periods[2]):Econ82 {
  return {sku,profit,period,qty,barcode:null,pack:1,name:sku,stock:1,net:profit+qty*100,
    unit:100,cogs:qty*100,extra:0,reason:'',sales:10000,refunds:0,ads:0,logistics:0,
    commission:0,storage:0,other:0,missing:[],refs:[sku+' '+period]}
}
function group(current:Econ82[]):Group85 {
  const before=new Map(current.map(r=>[r.sku,{...r,period:periods[1]}]))
  const shop={id:'М',market:'ozon',revision:'1',label:'М',lines:[],suggestions:{},count:1,
    periods:periods.slice(1),native81:current.map(r=>({...r,period:periods[0]}))}
  return {shop,current,before,duplicate:false}
}
const budget={cash:50000n,returns:0n,payments:0n,buffer:0n}
const run=(g:Group85)=>track114([g],budget,{'М':[2,1]})
const g=group([row('а',8000),row('б',1500),row('в',500),row('г',-100)])
const cards=run(g)
if (cards.length!==4 || cards[0].sku!=='г' || !cards[0].action.includes('Сократите') ||
    cards.some(c=>c.store!=='М'||!c.detail.includes(' Источник: '))) throw Error('Приоритет потерь и источники')
for (const [sku,role] of [['а','A'],['б','B'],['в','C']])
  if (!cards.find(c=>c.sku===sku)?.title.startsWith(role+' · X')) throw Error('ABC и стабильные продажи')
if (!cards.some(c=>c.status==='model') || track114([g],null,{}).some(c=>c.status==='model'))
  throw Error('Условия роста')
g.shop.native81![0].qty=1
if (!run(g).find(c=>c.sku==='а')?.title.includes('· Z')) throw Error('Нестабильные продажи')
g.shop.native81=[]
if (!run(g).every(c=>c.detail.includes('три соседних'))) throw Error('Две точки не подтверждают XYZ')
const pair=group([row('а',100,10),row('б',200,30)])
for (const p of pair.before.values()) p.qty=20
if (run(pair).some(c=>c.detail.includes('переток'))) throw Error('Нет связи товаров')
for (const p of [...pair.current,...pair.before.values()]) p.barcode='001'
if (run(pair).filter(c=>c.status==='check' && c.detail.includes('переток')).length!==1)
  throw Error('Один сигнал без двойного счёта')
for (const bad of [{...g,duplicate:true},group([{...row('а',10),profit:null}]),group([row('а',10),row('а',10)])])
  if (run(bad).some(c=>c.status!=='hold'||c.amount!==null)) throw Error('Неполная база')
