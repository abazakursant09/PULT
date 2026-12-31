// Node-only adapter to the seller calculation, no browser or persisted storage.
const fs = require('node:fs')
const ts = require('typescript')
require.extensions['.ts'] = (m, filename) => {
  const {outputText} = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  })
  m._compile(outputText, filename)
}
const {decisions62} = require('../lib/native-finance/decisions62')
const {key239} = require('../lib/native-finance/pilot239')
const {owner159} = require('../lib/native-finance/owner159')
const {fingerprint469} = require('../lib/native-finance/expenses469')
const {save82} = require('../lib/native-finance/economy82')
const cases = JSON.parse(fs.readFileSync(0,'utf8'))
function evaluate({shop, unit, extra, expenses}, mode) {
  const memory = new Map()
  const disk = {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}
  const period = shop.periods[1]
  if(mode!=='noCost') save82(disk,shop,'',period,[unit,extra],true)
  if(mode!=='noExpenses') disk.setItem(key239(shop),JSON.stringify([
    ...expenses,mode==='stale'?'outdated':fingerprint469(owner159(shop))
  ]))
  const sections=decisions62({shops:[shop],entries:[],goal:null,snapshot:null},disk)
  return [89,131,143].map(i=>{
    const rows=sections[i].rows.filter(r=>r.store===shop.id)
    if(rows.length!==1) throw Error(shop.id+' section '+i+' rows '+rows.length)
    const {amount,status,action}=rows[0]
    return {amount:amount===null?null:String(amount),status,action}
  })
}
console.log(JSON.stringify(cases.map(item=>Object.fromEntries(
  ['complete','noCost','noExpenses','stale'].map(mode=>[mode,evaluate(item,mode)])
))))
