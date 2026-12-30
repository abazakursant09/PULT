// Standalone synthetic acceptance only. Never include a real store or a network route.
const fs=require('node:fs'),path=require('node:path')

const root=path.resolve(__dirname,'..')
const target=path.resolve(root,'../output')
fs.mkdirSync(target,{recursive:true})
fs.mkdirSync(path.join(target,'pdf'),{recursive:true})
require('node:child_process').execFileSync(process.execPath,[
  require.resolve('tailwindcss/lib/cli.js'),'-i','styles/globals.css','-o',path.join(target,'journey-base.css'),'--minify'
],{cwd:root,stdio:'inherit'})
const code=`
import React from 'react'
import {createRoot} from 'react-dom/client'
import Layout from './app/dashboard/layout'
import ImportEntryPage from './app/dashboard/import/page'
import Page from './app/dashboard/stores/[storeId]/import/page'
import Login from './app/login/page'
import Account from './app/dashboard/account/page'
import Dashboard from './app/dashboard/page'
import Stores from './app/dashboard/stores/page'
import {LangProvider} from './lib/lang-context'
const path=location.pathname
const content=path==='/dashboard'?<Dashboard/>:
  path==='/dashboard/stores'?<Stores/>:
  path==='/dashboard/account'?<Account/>:
  path==='/dashboard/import'?<ImportEntryPage/>:
  /^[/]dashboard[/]stores[/][^/]+[/]import$/.test(path)?<Page/>:
  <p role="alert">Маршрут не подключён к синтетической проверке</p>
createRoot(document.getElementById('root')).render(<LangProvider>{path==='/login'?<Login/>:<Layout>{content}</Layout>}</LangProvider>)`
require('esbuild').build({stdin:{contents:code,loader:'tsx',resolveDir:root},tsconfig:path.join(root,'tsconfig.json'),bundle:true,minify:true,outfile:path.join(target,'journey.js'),jsx:'automatic',write:false,nodePaths:[process.env.NODE_PATH],define:{'process.env.NEXT_PUBLIC_FINANCE_HISTORY':JSON.stringify(process.env.PG570==='1'?'1':''),'process.env.NEXT_PUBLIC_API_URL':'""','process.env.NODE_ENV':'"production"'},
plugins:[{name:'offline',setup(b){
 b.onResolve({filter:/^next\/(link|navigation)$/},({path})=>({path,namespace:'offline'}))
 b.onLoad({filter:/.*/,namespace:'offline'},()=>({resolveDir:root,loader:'tsx',contents:`
 export default function Link(props){return <a {...props}/>}
 const router={push:url=>location.assign(url),replace:url=>location.replace(url)}
 export const useRouter=()=>router
 export const useSearchParams=()=>new URLSearchParams(location.search)
 export const usePathname=()=>location.pathname
 export const useParams=()=>({storeId:location.pathname.split('/')[3]})
 `}))
}}]}).then(({outputFiles})=>{
const css=fs.readFileSync(path.join(target,'journey-base.css'),'utf8')+(outputFiles.find(x=>x.path.endsWith('.css'))?.text||'')+['seller','ledger'].map(k=>fs.readFileSync(path.join(root,'styles',k+'.css'),'utf8')).join('\n')
const fonts=[['sans','ibmplexsans'],['mono','ibmplexmono'],['serif','sourceserif4']].map(([key,dir])=>{
const folder=path.join(root,'fonts',dir), names=fs.readdirSync(folder)
const font=names.find(n=>/Regular.ttf$/.test(n))||names.find(n=>/\.(ttf|woff2)$/.test(n))
return '@font-face{font-family:ledger'+key+';src:url(data:font/'+font.split('.').pop()+';base64,'+fs.readFileSync(path.join(folder,font),'base64')+')} :root{--font-ledger-'+key+':ledger'+key+'}'
}).join('')
const html='<!doctype html><html lang="ru" data-seller-theme="pearl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';connect-src \'self\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src data:;font-src data:"><title>Пульт · Синтетика</title><style>'+css+fonts+'*{box-sizing:border-box}body{margin:0}</style><body><div id="root"></div><script>'+outputFiles[0].text.replaceAll('/logos/pult-approved-42.webp','data:image/webp;base64,'+fs.readFileSync(path.join(root,'public/logos/pult-approved-42.webp'),'base64')).replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
fs.writeFileSync(path.join(target,'journey.html'),html)
})
