'use strict'
// Always use a fresh, hash-checked candidate. Never run a supplied directory.
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {dest,head,manifestHash,allowed,assets,inventoryOnly} = require('./candidate379.cjs')
const sha=data=>createHash('sha256').update(data).digest('hex')
function verifySource() {
  const disk=new Set()
  function visit(dir,prefix='') {
    for(const d of fs.readdirSync(dir,{withFileTypes:true})) {
      const file=path.join(dir,d.name), key=prefix+d.name
      if(d.isDirectory()) visit(file,key+'/')
      else if(d.isFile()) disk.add(key)
      else throw Error('Ссылка или специальный файл в сборке')
    }
  }
  visit(dest)
  const raw=fs.readFileSync(path.join(dest,'manifest.json'))
  if(!disk.delete('manifest.json') || sha(raw)!==manifestHash) throw Error('Манифест изменён')
  const m=JSON.parse(raw)
  if(m.head!==head || disk.size!==m.files.length) throw Error('Неполный состав сборки')
  for(const f of m.files) {
    if(!disk.delete(f.path) || !['HEAD','modified','added'].includes(f.source) ||
       !allowed(f.path,f.source!=='added')) throw Error('Путь вне списка исходников')
    const data=fs.readFileSync(path.join(dest,f.path))
    if(data.length!==f.bytes || sha(data)!==f.sha256) throw Error('Ошибка SHA-256: '+f.path)
    if(assets.has(f.path)) {
      if(f.source!=='HEAD'||assets.get(f.path)!==f.oid) throw Error('Ресурс вне HEAD')
    } else if(f.oid || data.includes(0) || !Buffer.from(data.toString()).equals(data))
      throw Error('Недопустимый бинарный файл')
  }
  return m.files
}
function verifyInventory() {
  const raw=fs.readFileSync(path.join(dest,'manifest.json'))
  const m=JSON.parse(raw), inv=m.inventory
  const check=(ok)=>{if(!ok) throw Error('Не пройдена сверка состава кандидата')}
  check(sha(raw)===manifestHash && m.head===head && inv.head===head)
  const seen=new Set()
  for(const f of m.files) {
    check(!seen.has(f.path.toLowerCase()) && allowed(f.path,f.source!=='added'))
    seen.add(f.path.toLowerCase())
    check(/^[0-9a-f]{64}$/.test(f.sha256) && Number.isSafeInteger(f.bytes) && f.bytes>=0)
    check(assets.has(f.path)?f.source==='HEAD'&&assets.get(f.path)===f.oid:!f.oid)
  }
  check(m.files.filter(f=>f.oid).length===4)
  for(const key of ['modified','added'])
    check(JSON.stringify(inv[key])===JSON.stringify(m.files.filter(f=>f.source===key).map(f=>f.path)))
  check(inv.deleted.every(p=>!seen.has(p.toLowerCase())))
  for(const p of ['backend/tests/sample.db','frontend/scripts/customer.xlsx','frontend/.env',
    'frontend/lib/native-finance/export.csv.ts','frontend/public/logos/other.webp','frontend/scripts/test_550.sqlite.py'])
    check(!allowed(p,true)&&!allowed(p,false))
  console.log({modified:inv.modified.length,added:inv.added.length,deleted:inv.deleted.length,
    excluded:inv.excluded,wave509:inv.wave509,pins:assets.size})
}
verifyInventory()
if(inventoryOnly) return
const files=verifySource()
const wave=JSON.parse(fs.readFileSync(path.join(dest,'manifest.json'),'utf8')).wave
const requested=['test_conflict454.py','test_intake464.py','revision474.test.ts','validation484.test.ts','ux494.test.ts']
const absent=requested.filter(name=>!wave.some(p=>p.endsWith('/'+name)))
const pyTests=wave.filter(p=>/^(frontend\/scripts|backend\/tests)\/test_\w+\.py$/.test(p))
const tsTests=wave.filter(p=>/^frontend\/lib\/native-finance\/[\w.-]+\.test\.ts$/.test(p))
console.log({wave:wave.length,absent})
console.log('Проверены исходники:',files.length)
const cwd = path.join(dest,'frontend')
const modules = path.resolve(__dirname,'../node_modules')
const results = []
const missing = []
const tmp = fs.mkdtempSync(path.join(path.dirname(dest),'smoke499-'))
const env = {NODE_PATH:modules,PYTEST_DISABLE_PLUGIN_AUTOLOAD:'1',PYTHONNOUSERSITE:'1',
  TEMP:tmp,TMP:tmp,TMPDIR:tmp,PYTHONDONTWRITEBYTECODE:'1',PIP_NO_INDEX:'1'}
for(const key of ['PATH','SystemRoot','ComSpec','PATHEXT']) if(process.env[key]) env[key]=process.env[key]
function run(name,cmd,args,input,childEnv=env) {
  const r=spawnSync(cmd,args,{cwd,env:childEnv,input,encoding:'utf8',timeout:90000,windowsHide:true})
  const text=(r.stderr||'')+(r.stdout||'')
  const status=r.status===0?'pass':'fail'
  if(r.error) missing.push(name+': '+r.error.code)
  if(status==='fail') {
    for(const m of text.matchAll(/(?:Cannot find module|Could not resolve|No module named) ['"]([\w@./-]+)['"]/g))
      missing.push(m[1])
  }
  // Do not persist stack traces, filesystem paths or environment contents.
  const summary=text.match(/\b\d+ passed\b/)?.[0]
  results.push({name,status,summary})
  console.log(name,status,summary||'')
}
run('Синтаксис Python 449–508','python',['-B','-I','-c',
  'import pathlib,sys; [compile(pathlib.Path(p).read_bytes(),p,"exec") for p in sys.argv[1:]]',
  ...wave.filter(p=>p.endsWith('.py')).map(p=>path.join(dest,p))])
run('Сборка seller-desk',process.execPath,['scripts/build-desk.cjs'])
const bundle=path.join(dest,'output/seller.js')
const bundleHash=fs.existsSync(bundle)&&fs.statSync(bundle).size
  ? createHash('sha256').update(fs.readFileSync(bundle)).digest('hex'):null
if(!bundleHash) results[0].status='fail'
run('Сборка journey',process.execPath,['scripts/journey.cjs'])
const htmlFile=path.join(dest,'output/journey.html')
const html=fs.existsSync(htmlFile)?fs.readFileSync(htmlFile,'utf8'):''
const addedTests=files.filter(f=>f.source==='added' && /(?:\/test_[\w]+\.py|\.test\.tsx?|\d+test\.py)$/.test(f.path)).length
const embedded=files.filter(f=>f.oid)
if(embedded.length!==4 || !embedded.every(f=>{
  const data=fs.readFileSync(path.join(dest,f.path))
  return f.source==='HEAD' && createHash('sha256').update(data).digest('hex')===f.sha256 &&
    html.includes((f.path.endsWith('.webp')?'data:image/webp':'data:font/'+path.extname(f.path).slice(1))+';base64,'+data.toString('base64'))
})) {
  results.at(-1).status='fail'
  missing.push('journey: встроенные шрифты или логотип')
}
const tests=['gate339','journey371','journey376']
for(const test of ['history389','links399','guard419','priority429']) {
  const source={guard419:'gate339',priority429:'priority359'}[test] || test
  for(const file of [source+'.ts',test+'.test.ts']) {
    const p='lib/native-finance/'+file
    if(!fs.existsSync(path.join(cwd,p))) missing.push(p)
    else if(file.endsWith('.test.ts')) tests.push(test)
  }
}
const indexedTest='frontend/lib/native-finance/local509.test.ts'
for(const file of tsTests) if(file!==indexedTest) tests.push(path.basename(file,'.test.ts'))
for(const test of tests) {
  const file='lib/native-finance/'+test+'.test.ts'
  run(test,process.execPath,['-e',`
    const result=require('esbuild').buildSync({entryPoints:[process.argv[1]],
      bundle:true,platform:'node',write:false,nodePaths:[process.env.NODE_PATH]})
    new Function('require',result.outputFiles[0].text)(require)
  `,file])
}
// test514 exercises history, not the exported IndexedDB test promise.
const browserEnv={...env}
for(const k of ['LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)','PLAYWRIGHT_BROWSERS_PATH'])
  if(process.env[k]) browserEnv[k]=process.env[k]
const browserCode=String.raw`
import sys
from playwright.sync_api import sync_playwright
origin='https://offline509.invalid/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=['--disable-background-networking','--no-first-run'])
    try:
        ctx=browser.new_context(offline=True,service_workers='block')
        ctx.route('**/*',lambda r: r.fulfill(status=200,content_type='text/html',body='<html></html>') if r.request.url==origin else r.abort())
        page=ctx.new_page()
        page.goto(origin)
        assert page.evaluate('!navigator.onLine')
        page.add_script_tag(content=sys.stdin.buffer.read().decode('utf8'))
        page.evaluate('async () => { if (!window.localTest509?.tested509?.then) throw Error("tested509"); await window.localTest509.tested509 }')
    finally:
        browser.close()
`
const bundle509=require('esbuild').buildSync({entryPoints:[path.join(dest,indexedTest)],
  platform:'browser',format:'iife',globalName:'localTest509',write:false,bundle:true}).outputFiles[0].contents
run('local509 IndexedDB','python',['-B','-c',browserCode],Buffer.from(bundle509),browserEnv)
run('test514',process.execPath,['scripts/test514.cjs'],undefined,browserEnv)
// Node honors NODE_PATH, but esbuild's stdin resolver needs explicit nodePaths.
// Set only that option in this child; run the original browser assertions unchanged.
run('value544',process.execPath,['-e',`
  const id=require.resolve('esbuild'), es=require(id)
  require.cache[id].exports={...es,buildSync(options){
    return es.buildSync({...options,nodePaths:[process.env.NODE_PATH]})
  }}
  require(require('node:path').resolve('scripts/value544.cjs'))
`],undefined,browserEnv)
run('session369 + archive', 'python',['-B','-m','pytest','--noconftest','-p','no:cacheprovider',
  '--basetemp',path.join(tmp,'pytest'),'-q','scripts/test_session369.py',
  'scripts/test_archive209.py','scripts/test_archive214.py'])
run('Импорты history389','python',['-I','-B','-c',[
  'import sys, pathlib, importlib',
  'root=pathlib.Path.cwd().resolve()',
  'sys.path[:0]=[str(root),str(root/"scripts"),str(root.parent/"backend")]',
  'for name in ("scripts.host449","host449","scripts.history389","history389","scripts.session369","session369","archive209","tasks.native_finance.forms219","tasks.native_finance.source350","tasks.native_finance.item_bridge"):',
  ' m=importlib.import_module(name)',
  ' assert pathlib.Path(m.__file__).resolve().is_relative_to(root.parent)',
  ' assert not name.endswith("history389") or hasattr(m,"History389")'
].join('\n')])
run('history389 + host449','python',['-B','-m','pytest','--noconftest','-p','no:cacheprovider',
  '--basetemp',path.join(tmp,'history'),'-q','scripts/test_history389.py',
  ...pyTests.filter(p=>p.startsWith('frontend/')).map(p=>path.join(dest,p))])
env.PYTHONPATH=path.join(dest,'backend')
// Give each workbook suite the existing per-process limit and report its outcome separately.
for(const file of ['backend/tests/test_detect409.py','backend/tests/test_bulk410.py',
  'backend/tests/test_scale441.py',...pyTests.filter(p=>p.startsWith('backend/'))]){
  const suite=path.basename(file,'.py')
  run(suite,'python',['-B','-m','pytest','--noconftest','-p','no:cacheprovider',
    '--basetemp',path.join(tmp,suite),'-q',path.join(dest,file)])
}
const excluded=['fonts/ibmplexsans','fonts/ibmplexmono','fonts/sourceserif4','public/logos/pult-approved-42.webp']
  .filter(p=>!fs.existsSync(path.join(cwd,p)))
const report={head,manifestHash,bundleHash,journeyHash:html?createHash('sha256').update(html).digest('hex'):null,
  verifiedFiles:files.length,addedTests,waveTests:[...pyTests,...tsTests],absent,results,missing:[...new Set(missing)],
  excluded,scope:'Сборка части интерфейса и синтетические тесты. Локальные node_modules и Python вне кандидата. Полный браузерный сценарий не запускался.'}
fs.writeFileSync(path.join(dest,'smoke384.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
console.log({addedTests,missing:report.missing,excluded})
if(missing.length || results.some(r=>r.status!=='pass')) process.exitCode=1
