// Standalone synthetic acceptance only. Never include a real store or a network route.
const fs=require('node:fs'),path=require('node:path')
const {execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const target=path.resolve(root,'../output')
fs.mkdirSync(target,{recursive:true})
const code=`
import React from 'react'
import {createRoot} from 'react-dom/client'
import Layout from './app/dashboard/layout'
import Page from './app/dashboard/stores/[storeId]/import/page'
createRoot(document.getElementById('root')).render(<Layout><Page/></Layout>)`
require('esbuild').build({stdin:{contents:code,loader:'tsx',resolveDir:root},tsconfig:path.join(root,'tsconfig.json'),bundle:true,minify:true,jsx:'automatic',write:false,nodePaths:[process.env.NODE_PATH],define:{'process.env.NODE_ENV':'"production"'},
plugins:[{name:'offline',setup(b){
 b.onResolve({filter:/^(@\/lib\/api|next\/link|next\/navigation)$/},({path})=>({path,namespace:'offline'}))
 b.onLoad({filter:/.*/,namespace:'offline'},()=>({resolveDir:root,loader:'tsx',contents:`
 export default function Link(props){return <a {...props}/>}
 export const useRouter=()=>({})
 export const usePathname=()=>'/dashboard/stores/sample/import'
 export const useParams=()=>({storeId:'sample'})
 export const nativeIntakeDocumentReview=()=>undefined
 export const api={marketplaceStores:{imports:async()=>({store:{status:'active',marketplace:location.hash.slice(1),label:'Синтетический магазин'}})},
 csvImport:{history:async()=>[],templateUrl:()=>'#'},
 nativeFinancePreview:{availability:async()=>({enabled:true,needsBinding:false,intakeRequired:true,history:await window.saved()}),
 analyze:async(id,files,dates,save=false)=>window.calculate(await Promise.all(files.map(async f=>btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer()))))),dates,save)}}
 `}))
}}]}).then(({outputFiles})=>{
const css=['globals','seller','ledger'].map(k=>fs.readFileSync(path.join(root,'styles',k+'.css'),'utf8')).join('\n')
const fonts=[['sans','ibmplexsans'],['mono','ibmplexmono'],['serif','sourceserif4']].map(([key,dir])=>{
const folder=path.join(root,'fonts',dir), names=fs.readdirSync(folder)
const font=names.find(n=>/Regular.ttf$/.test(n))||names.find(n=>/\.(ttf|woff2)$/.test(n))
return '@font-face{font-family:ledger'+key+';src:url(data:font/'+font.split('.').pop()+';base64,'+fs.readFileSync(path.join(folder,font),'base64')+')} :root{--font-ledger-'+key+':ledger'+key+'}'
}).join('')
const html='<!doctype html><html lang="ru" data-seller-theme="pearl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src data:;font-src data:"><title>Пульт · Синтетика</title><style>'+css+fonts+'*{box-sizing:border-box}body{margin:0}</style><body><div id="root"></div><script>'+outputFiles[0].text.replaceAll('/logos/pult-approved-42.webp','data:image/webp;base64,'+fs.readFileSync(path.join(root,'public/logos/pult-approved-42.webp'),'base64')).replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
fs.writeFileSync(path.join(target,'stock-check.html'),html)
})
