// From repo root: node frontend/scripts/coverage589.cjs [--check]
// Requires installed frontend dependencies and Playwright's local Chromium.
const path=require('node:path'), fs=require('node:fs'), assert=require('node:assert/strict')
const {chromium}=require('@playwright/test')
const {buildSync}=require('esbuild')
const root=path.resolve(__dirname,'..')
const out=path.resolve(root,'../output/render589')
const checkOnly=process.argv.includes('--check')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
const ids=[1,2,4,5,8,10,15,18,29,30,34,39,40,41,52,79,118,139]
const sources=['Продажи и расходы','Вклад за два периода','Цена и затраты','План и факт рекламы',
 'Пара продаж и затраты','Прогноз и факт','История прогнозов','Себестоимость и продажи',
 'SKU, вклад и дни','Остаток и поставки','Закупка и сохранённый план','История цен и выкупов',
 'История рекламы и вклада','Продажи за три цикла','Два периода возвратов','Месяцы, отсутствие и промо',
 'Две пары периодов + freeze87','Два периода + отметка mark148']
const inputs={}, checks={}, functions={}
// Context entries point to the very same shop and profitBasis item. Plain
// JSON copies lose identity and correctly trigger the application's holds.
function encode(x){
 const seen=new Map()
 return JSON.stringify(x,(_,v)=>{
   if(typeof v==='bigint')return {int589:String(v)}
   if(!v||typeof v!=='object')return v
   if(seen.has(v))return {ref589:seen.get(v)}
   seen.set(v,seen.size)
   return v instanceof Map?{map589:[...v]}:v instanceof Set?{set589:[...v]}:v
 })
}
// Snapshot arguments at call time (some tests mutate them later). No returned
// Insight, expected title or expected money is transmitted to the browser.
const fixture=read('scripts/coverage587.cjs')
 .replace('capture587(result)','capture587(result,args)')
 .replace('r=>capture(id,r)','(r,args)=>capture(id,r,args)')
 .replace('function capture(id,result)', 'function capture(id,result,args)')
 .replace('list.push([r.status',`
    const [st,n,t,d]=expected[id]
    if(ids.includes(id)&&!checks[id]&&r.title===t&&r.status===st&&String(r.amount)===String(n)&&(!d||r.detail.includes(d))){
      checks[id]=[st,n,t,r.detail,r.action]
      functions[id]=cases[id]
      if(id<118)inputs[id]=encode({args,index:rows.indexOf(r)})
    }
    list.push([r.status`)
new Function('ids','checks','functions','inputs','encode','__dirname','require','console',fixture)(
 ids,checks,functions,inputs,encode,__dirname,require,{log(){}})
assert.equal(Object.keys(checks).length,18)
assert.equal(Object.keys(inputs).length,16)
if(!checkOnly)fs.mkdirSync(out,{recursive:true})

const imports=Object.values(functions).map(fn=>"import {"+fn+"} from './lib/native-finance/"+fn+"'").join('\n')
const entry=imports+`
import {decisions62} from './lib/native-finance/decisions62'
import {freeze87} from './lib/native-finance/forecast87'
import {mark148} from './lib/native-finance/follow148'
// Use the application's section order and labels, not another run's report.
window.sectionNames589=()=>decisions62({
  shops:[{id:'labels589',label:'Синтетика',market:'ozon',costScope:'labels589',
    revision:'v1',count:2,lines:[],suggestions:{},
    periods:['2026-04-01/2026-04-30','2026-05-01/2026-05-31']}],
  entries:[],goal:null,snapshot:null
},window.localStorage).map(section=>section.name)
const algorithms={${Object.entries(functions).map(([id,f])=>id+':'+f)}}
function forecastArgs(disk){
 const jul='2026-07-01/2026-07-31',aug='2026-08-01/2026-08-31',sep='2026-09-01/2026-09-30'
 const row=period=>({sku:'A',period,qty:20,stock:5,unit:5000,profit:20000,cogs:100000,net:120000,extra:0,
   refs:['1'],missing:[],ads:0,refunds:0,logistics:0,commission:0,storage:0,other:0,pack:null,barcode:null,name:null,sales:120000,reason:''})
 const group=(a,b)=>({shop:{periods:[a,b],costScope:'user',market:'ozon',id:'A'},
   current:[row(b)],before:new Map([['A',row(a)]]),duplicate:false})
 const prior=group(jul,aug)
 freeze87(prior.shop,forecast87([prior],disk)[0],disk)
 return [[group(aug,sep)],disk]
}
function ownerArgs(disk){
 const a='2024-02-01/2024-02-29',b='2024-03-01/2024-03-31'
 const old={sku:'01',period:a,qty:29,profit:2900,reason:'',refs:['Акт 1'],pack:1,barcode:'001'}
 const now={...old,period:b,qty:35,profit:3150,refs:['Акт 2']}
 const shop={id:'А',market:'ozon',costScope:'local',periods:[a,b]}
 const basis=JSON.stringify([old.sku,a,old.pack,old.barcode,old.qty,old.sales,old.net,old.profit,
   old.cogs,old.extra,old.commission,old.logistics,old.refunds,old.ads])
 mark148(disk,{...shop,periods:['2024-01-01/2024-01-31',a]},
   {sku:old.sku,basis,period:a,title:'Цена',action:'Проверить скидку'})
 return [{shop,current:[now],before:new Map([['01',old]]),duplicate:false},[],disk]
}
window.calculate=({id,raw,label,source})=>{
 const data=new Map()
 const disk={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
 const seen=[]
 function decode(v){
   if(!v||typeof v!=='object')return v
   if(v.ref589!=null)return seen[v.ref589]
   if(v.int589!=null)return BigInt(v.int589)
   const i=seen.push(v)-1
   for(const k of Object.keys(v))v[k]=decode(v[k])
   return seen[i]=v.map589?new Map(v.map589):v.set589?new Set(v.set589):v
 }
 const {args,index}=raw?decode(JSON.parse(raw)):
   {args:id===118?forecastArgs(disk):ownerArgs(disk),index:0}
 const result=algorithms[id](...args)
 const rows=id===34?result.rows:id===118?result[3]:result
 const row=rows[index]
 if(!row)throw Error('Нет результата '+id)
 const tuple=r=>[r.status,r.amount==null?null:String(r.amount),r.title,r.detail,r.action]
 let ctx='не проверен'
 if(id<=18){
   try{
     const section=decisions62(args[0],disk)[id]
     ctx=section.rows.some(r=>JSON.stringify(tuple(r))===JSON.stringify(tuple(row)))?'совпал':'нет совпадения'
   }catch(e){ctx='неполный контекст: '+String(e).slice(0,120)}
 }
 const main=document.querySelector('main')
 main.replaceChildren()
 function line(tag,txt){const el=document.createElement(tag);el.textContent=txt;main.append(el)}
 line('small','СИНТЕТИКА    /    № '+id+'    /    '+label)
 line('p',source+' · не XLSX')
 line('h1',row.title)
 const n=row.amount
 line('strong',({fact:'Факт',check:'Проверка',model:'Модель'})[row.status]+(n==null?'':'   ·   '+n+' коп.'))
 line('p',row.detail)
 line('small','СЛЕДУЮЩИЙ ШАГ')
 line('p',row.action)
 line('footer','Прямой расчёт в Chromium · тестовый стенд, не Seller62')
 return {tuple:tuple(row),ctx,count:rows.length,index}
}
`
async function main(){
 const code=buildSync({stdin:{contents:entry,resolveDir:root,loader:'ts'},bundle:true,write:false,
   nodePaths:(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean),
   tsconfig:path.join(root,'tsconfig.json'),jsx:'automatic',
   define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_FINANCE_HISTORY':'"0"','process.env.NEXT_PUBLIC_API_URL':'""'}}).outputFiles[0].text
 const browser=await chromium.launch({headless:true,
   args:['--disable-background-networking','--disable-component-update','--no-proxy-server']})
 const matrix=[]
 try{
   const page=await browser.newPage({viewport:{width:1080,height:840},serviceWorkers:'block'})
   const origin='http://127.0.0.1/'
   await page.route('**/*',route=>route.request().url()===origin?
     route.fulfill({contentType:'text/html',body:'<!doctype html>'}):route.abort())
   await page.goto(origin)
   await page.setContent('<!doctype html><meta charset=utf-8><style>body{background:#242525;color:#fff4df;font:21px/1.5 Segoe UI, sans-serif}main{padding:42px;border:1px solid #bca580;background:#2e3031;white-space:pre-line}small,strong{color:#ebcfa3;letter-spacing:1px}h1{font-size:32px;line-height:1.2}footer{border-top:1px solid #736555;padding-top:20px;font-size:16px;color:#ded4bf}</style><main></main>')
   await page.addScriptTag({content:code})
   const names=await page.evaluate(()=>window.sectionNames589())
   for(const [i,id] of ids.entries()){
     const label=names[id]
     assert(typeof label==='string' && label.trim(), 'Missing section label: '+id)
     const source=sources[i],fn=functions[id]
     try{
       const record=await page.evaluate(x=>window.calculate(x),{id,raw:inputs[id],label,source})
       assert.deepEqual(record.tuple,checks[id])
       const panel=page.locator('main'), txt=await panel.innerText()
       assert(!/NaN|undefined|Infinity/.test(txt)&&txt.includes(record.tuple[2])&&txt.includes(record.tuple[4].slice(0,12)))
       const shot=String(id).padStart(3,'0')+'.png'
       const png=await panel.screenshot(checkOnly?{type:'png'}:{path:path.join(out,shot)})
       assert(png.length>0, 'Empty screenshot: '+id)
       matrix.push({id,label,fn,source,shot,...record})
       console.log(id,fn,record.ctx)
     }catch(e){console.error(id,e.message.slice(0,500));matrix.push({id,label,source,fn,error:e.message})}
   }
 }finally{await browser.close()}
 const passed=matrix.filter(r=>r.shot).length
 if(checkOnly){
   assert.equal(passed,ids.length)
   console.log('PASS '+passed+'/'+ids.length+' (no files written)')
   return
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(matrix,null,2))
 const lines=['# 589 · Проверка 18 разделов C','',
   'Chromium: '+passed+'/18. Запуск из корня: `node frontend/scripts/coverage589.cjs`.',
   'Сравнение с coverage587: статус, копейки, заголовок, пояснение и действие. Суммы не складываются. — означает отсутствие денежной метрики.',
   'Входы — синтетические аргументы модульных тестов, включая уже вычисленные показатели. №118 — прогноз из предыдущей пары; №139 — отметка решения без карточек прибыли.',
   'Снимки тестового стенда, не Seller62. Отдельная колонка — вызов decisions62 с тем же контекстом, где применимо. Не проверены путь через prepare250, ввод в UI, XLSX, БД и корректность самих формул независимым эталоном.','',
   '| № | Раздел | Вход | Функция | Итог | Коп. | decisions62 | Снимок |','|---|---|---|---|---|---|---|---|',
   ...matrix.map(r=>[ '',r.id,r.label,r.source,r.fn,r.error?'ОШИБКА':'PASS '+r.tuple[0],r.tuple?.[1]??'—',r.ctx??'—',r.shot?'[PNG]('+r.shot+')':'—',''].join('|'))]
 fs.writeFileSync(path.join(out,'matrix.md'),lines.join('\n')+'\n')
 assert.equal(passed,18)
}
main().catch(e=>{console.error(e);process.exitCode=1})
