const path=require('node:path')
const root=path.resolve(__dirname,'..')
require('esbuild').build({
 entryPoints:[path.join(root,'scripts/seller-desk.tsx')],
 outfile:path.join(root,'../output/seller.js'),
 tsconfig:path.join(root,'tsconfig.json'),bundle:true,minify:true,jsx:'automatic',
 nodePaths:process.env.NODE_PATH?[process.env.NODE_PATH]:[],
 define:{'process.env.NODE_ENV':'"production"'},
 plugins:[{name:'offline',setup(b){
 b.onResolve({filter:/^@\/lib\/api$/},()=>({path:'disabled',namespace:'offline'}))
 b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:'export const api={};export const nativeIntakeDocumentReview=()=>undefined'}))
 }}]
})
