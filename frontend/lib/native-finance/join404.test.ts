import { decisions62 } from './decisions62'
import { write66 } from './cost66'
import type { PulseShop } from './types'

const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const values=new Map<string,string>()
const disk={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}}
function item(sku:string,drop:number) {
  const old={sku,period:periods[0],amount:900,qty:2,sales:1000,complete:true,
    detail:'Начисления',refs:['Акт 1'],missing:[]}
  return {...old,period:periods[1],amount:900-drop,refs:['Акт 2'],previous67:old}
}
function shop(id:string,market:string,items66:ReturnType<typeof item>[]) {
  const loss={sku:'01',case:'Д1',label:'Недостача',status:'open',reason:'Акт',
    loss:500,paid:200,outstanding:300,refs:['Недостача '+id]}
  const s={id,market,items66,periods,label:id,revision:'1',costScope:'synthetic',lines:[],suggestions:{},count:2,
    losses218:{items:[loss]}}
  for(const r of items66) if(r.sku!=='03')write66(disk,s,r.sku,100n)
  return s
}
const wb=shop('А','wildberries',[item('01',300),item('02',200),item('03',100)])
const oz=shop('Б','ozon',[item('01',100)])
const run=(shops:PulseShop[])=>decisions62({shops,entries:[],snapshot:null,goal:null},disk)
const sections=run([wb,oz])
const plan=sections.find(s=>s.name==='План по товарам')!.rows
if(plan.length!==4 || plan[0].store!=='А' || plan[1].store!=='Б' ||
    plan[0].amount!==-300n || plan[1].amount!==-100n ||
    !plan.some(r=>r.sku==='03' && r.status==='hold' && r.amount===null))throw Error('Порядок и блокировка плана')
for(const name of ['С чего начать','План по товарам','Приоритеты по деньгам']){
  const rows=sections.find(s=>s.name===name)!.rows.filter(r=>r.store && r.sku)
  if(!['А','Б'].every(store=>rows.some(r=>r.store===store && r.sku==='01')))
    throw Error('Нет независимых сигналов двух магазинов: '+name)
  if(rows.some(r=>r.store==='А' && /акци|промо/i.test(r.title)))throw Error('Нет оснований для акции WB')
  if(new Set(rows.map(r=>JSON.stringify([r.store,r.sku]))).size!==rows.length)throw Error('Повтор: '+name)
}
if(plan.some(r=>r.store==='А' && (r.status==='model' || /акци|промо/i.test(r.title+r.action))))
  throw Error('Изменение вклада WB не доказывает акцию')
const repeated=run([wb,wb,oz]).find(s=>s.name==='План по товарам')!.rows
if(repeated.filter(r=>r.store==='Б').length!==1 || repeated.filter(r=>r.store==='А' && r.sku==='01').length>1)
  throw Error('Повтор магазина не должен умножать сигналы')
