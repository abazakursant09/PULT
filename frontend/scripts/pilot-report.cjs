// Standalone synthetic acceptance only. Never include a real store or a network route.
const fs=require('node:fs'),path=require('node:path')
const {execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const target=path.resolve(root,'../output')
fs.mkdirSync(target,{recursive:true})
const data=execFileSync('python',['-B','backend/tests/test_pilot_report.py'],{cwd:path.dirname(root),encoding:'utf8'})
const code=`
import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {OwnerReport} from './components/stores/NativeFinancePreview'
import {previewSections} from './lib/native-finance/reconciliation-csv'
const reports=${JSON.stringify(JSON.parse(data))}
const shops={wb:'Wildberries',ozon:'Ozon',ym:'Яндекс Маркет'}
function Report(){
 const [key,change]=useState('wb')
 const data=reports[key]
 const sections=previewSections(data)
 const summary=sections.find(s=>s.key==='owner-logistics')?.lines[0]
 return <main className="ledger l-page">
  <header><div className="l-caps">Бизнес-пульт　/　Синтетические данные</div>
  <nav>{Object.entries(shops).map(([id,name])=><button type="button" className="l-btn" key={id} aria-pressed={id===key} onClick={()=>change(id)}>{name}</button>)}</nav>
  <h1 className="l-serif l-h1">{shops[key]} · Итоги магазина</h1>
  <p>{data.intake.files} XLSX　·　{data.intake.periods.map(p=>p.split('/').map(d=>d.split('-').reverse().join('.')).join(' — ')).join('  /  ')}</p>
  {summary&&<p className="lead">Доставка　<b className="l-num">{summary.amount}</b>　{summary.detail.split('. ')[0]}</p>}
  <nav aria-label="Разделы">{[['source','Товары'],['pilot-margin-balance','Вклад групп'],['pilot-impact-repeat','Возвраты'],['pilot-impact-ads','Реклама'],['pilot-impact-price','Акции'],['pilot-capital-gap','Деньги']].filter(([s])=>s==='source'||sections.some(v=>v.key===s)).map(([s,t])=><button type="button" className="l-btn" key={s} onClick={()=>document.querySelector('[data-section="'+s+'"]')?.scrollIntoView()}>{t}</button>)}</nav>
  </header>
  <OwnerReport key={key} data={data}/>
 </main>
}
createRoot(document.getElementById('root')).render(<Report/>)`
require('esbuild').build({stdin:{contents:code,loader:'tsx',resolveDir:root},tsconfig:path.join(root,'tsconfig.json'),bundle:true,minify:true,jsx:'automatic',write:false,nodePaths:[process.env.NODE_PATH],define:{'process.env.NODE_ENV':'"production"'},
plugins:[{name:'offline',setup(b){
 b.onResolve({filter:/^@\/lib\/api$/},()=>({path:'disabled',namespace:'offline'}))
 b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:'export const api={};export const nativeIntakeDocumentReview=()=>undefined'}))
}}]}).then(({outputFiles})=>{
const css=['globals','ledger'].map(k=>fs.readFileSync(path.join(root,'styles',k+'.css'),'utf8')).join('\n')
const fonts=[['sans','ibmplexsans'],['mono','ibmplexmono'],['serif','sourceserif4']].map(([key,dir])=>{
const folder=path.join(root,'fonts',dir), names=fs.readdirSync(folder)
const font=names.find(n=>/Regular.ttf$/.test(n))||names.find(n=>/\.(ttf|woff2)$/.test(n))
return '@font-face{font-family:ledger'+key+';src:url(data:font/'+font.split('.').pop()+';base64,'+fs.readFileSync(path.join(folder,font),'base64')+')} :root{--font-ledger-'+key+':ledger'+key+'}'
}).join('')
const html='<!doctype html><html lang="ru" data-seller-theme="pearl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';font-src data:"><title>Пульт · Синтетика</title><style>'+css+fonts+`
*{box-sizing:border-box}body{margin:0}.ledger.l-page{padding:28px clamp(16px,4vw,48px) 48px;max-width:1160px;margin:auto}.ledger nav{display:flex;flex-wrap:wrap;gap:12px;margin:18px 0 24px}.ledger nav [aria-pressed=true]{background:var(--text)!important;color:var(--bg)!important}.ledger header .lead{font-size:19px;color:var(--violet-text)}.ledger header{line-height:1.55}.ledger p{overflow-wrap:anywhere}
@media print{.ledger nav,.ledger details summary{display:none}.ledger .l-owner{margin:12px 0!important;padding:12px;font-size:12px;line-height:1.3}.ledger .l-owner h3{font-size:21px}.ledger .l-owner>div,.ledger h3,.ledger header{break-inside:avoid}.ledger article h3,.ledger article>p{break-after:avoid}.ledger .l-owner details{font-size:10px}.ledger .l-owner li{display:inline}.ledger .l-owner li+li:before{content:" · "}.ledger.l-page{padding:0}.ledger .l-owner-values b{font-size:15px}.ledger ul{padding-left:17px}}
</style><body class="s-app"><div id="root"></div><script>`+outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
fs.writeFileSync(path.join(target,'cabinet.html'),html)
})
