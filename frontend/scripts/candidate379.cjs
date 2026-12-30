'use strict'
// Run with node frontend/scripts/candidate379.cjs. No checkout, install or build.
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const root = path.resolve(__dirname, '../..')
const limit = 2 * 1024 * 1024
const inventoryOnly=process.argv.includes('--inventory')
const nextWave=/(?:^|[^\d])(?:509|5[1-5]\d|56[0-8])(?:\.test)?\.(?:[cm]?[jt]sx?|py)$/
const hash = data => createHash('sha256').update(data).digest('hex')
function check(ok, msg) { if (!ok) throw Error(msg) }
function git(args, input) {
  const r = spawnSync('git', ['--no-optional-locks','-c','core.fsmonitor=false', ...args], {
    cwd:root, input, maxBuffer:128*1024*1024,
    env:{...process.env, GIT_NO_LAZY_FETCH:'1', GIT_ALLOW_PROTOCOL:'', GIT_TERMINAL_PROMPT:'0'}
  })
  check(r.status === 0, 'Ошибка Git: '+args[0])
  return r.stdout
}
const list = args => git(args).toString().split('\0').filter(Boolean)
check(path.resolve(git(['rev-parse','--show-toplevel']).toString().trim()) === root, 'Нужна отдельная копия')
const head = git(['rev-parse','--verify','HEAD']).toString().trim()
const scope = ['--','frontend','backend']
const harness = /^frontend\/scripts\/(?:(?:archive\d+|test_archive\d+|session369|journey|seller\d+|pilot_browser|check_stock|accept60|books65|empty72|follow72|full73|picker60|solo7[34]|trio72|[a-z]+\d+test)\.py|(?:journey|build-desk|pilot-report|check-stock|check-owner-component|candidate379)\.cjs|(?:check-owner-review|verify-native-finance-reconciliation)\.mjs|seller-desk\.tsx)$/
// Only pinned project blobs; never overlay assets from the working directory.
const assets = new Map([
  ['frontend/fonts/ibmplexsans/IBMPlexSans[wdth,wght].ttf','30f837e8b02e8ecddce6cbebc425b1f422392515'],
  ['frontend/fonts/ibmplexmono/IBMPlexMono-Regular.ttf','0c9770d5183ba60dc4350d3e011b782a320761ae'],
  ['frontend/fonts/sourceserif4/SourceSerif4[opsz,wght].woff2','58843cd65d64b593a81e50073ec5f864b77e2120'],
  ['frontend/public/logos/pult-approved-42.webp','1af4913aa71ad606af7bdfe7d0bb682c40694127']
])
function allowed(p, base) {
  if (/(?:^|\/)(?:\.env[^/]*|private|secrets?|credentials?|customer[s]?|uploads?|originals?|backups?|exports?|reports?|databases?)(?:\/|$)|\.(?:xlsx?|xlsm|csv|tsv|db|sqlite3?|pdf|pem|key|jsonl|parquet|dump|zip|bak|bin|env)(?:[.-]|$)/i.test(p)) return false
  if (nextWave.test(p) && /^frontend\/scripts\/[a-zA-Z_]\w+\.(?:py|cjs|mjs|tsx?)$/.test(p)) return true
  if (p==='frontend/scripts/test_snapshot508.py') return true
  if (/^(?:.*\/)?(?:reports?|exports?|databases?|customer[s]?|private|secrets?|backups?)(?:\/|$)/i.test(p) ||
      /\.(?:env|db|sqlite3?|xlsx?|csv|pdf|zip|jsonl|parquet|dump|bak|bin)(?:[.-]|$)/i.test(p)) return false
  if (/^frontend\/scripts\/(?:host449|test_host449|test_conflict454|test_intake464)\.py$/.test(p)) return true
  if (p==='frontend/scripts/inventory329.cjs') return true
  if (/^backend\/tests\/test_(?:account_profile|alignment|assortment|expense_audit|memory|pilot_capital|pilot_impact|pilot_margin|scenario|stock_calendar|stock_integration|stock_route|unified_accruals|verified_offers)\.py$/.test(p)) return true
  if (p==='backend/tests/test_delivery_watch.py') return true
  if (/^frontend\/scripts\/(?:test_)?(?:history389|links399|detect409|guard419|priority429)\.(?:py|cjs)$/.test(p)) return true
  if (assets.has(p)) return base
  if (/^frontend\/lib\/native-finance\/reference388\/(?:A|B|C|analysis|groups|jobs|mix|model316|money|report|sim|trend)\.js$/.test(p)) return true
  if (!/^[\w.()[\]@/-]+$/.test(p) || p.split('/').some(s=>!s || s.startsWith('.') ||
      /^(node_modules|dist|build|output|tmp|data|public|assets|coverage|__pycache__|fixtures|originals|uploads)$/i.test(s))) return false
  if (harness.test(p) || ['frontend/scripts/test_session369.py','frontend/scripts/smoke384.cjs'].includes(p)) return true
  if (/^backend\/tests\//.test(p))
    return /^backend\/tests\/(?:forms219|test_\w*\d+|test_native_finance\w*|test_owner_\w+|test_(?:pilot_report|promo_cycle|selfservice))\.py$/.test(p)
  if (/^(backend\/tasks\/native_finance\/\w+\.py|frontend\/(?:lib\/native-finance|components\/stores)\/[\w.-]+\.tsx?|frontend\/styles\/seller-desk\.css)$/.test(p)) return true
  if (!base) return false
  return /^backend\/(?:\w+\.py|(?:models|routers|services|tasks|schemas|repositories|logic|runtime_application|runtime_binding|runtime_envelope|cognition_binding|constitutional_enforcement|operational_review|replay_chain|root_constitution)\/[\w/]+\.py|requirements(?:-ci)?\.(?:in|lock)|pytest\.ini)$/.test(p) ||
    /^frontend\/(?:(?:app|components|config|hooks|lib|styles)\/.+\.(?:tsx?|jsx?|css)|package(?:-lock)?\.json|tsconfig\.json|(?:next|postcss|tailwind)\.config\.js|middleware\.ts|next-env\.d\.ts)$/.test(p)
}
const files = new Map()
const excluded={base:0,modified:0,added:0,pinnedOverrides:0}
const deleted=[]
const tracked=new Set()
const changes = new Set(list(['diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',head,...scope]))
for (const line of list(['ls-tree','-rlz',head,...scope])) {
  const [info,p] = line.split('\t')
  tracked.add(p)
  if (!allowed(p,true)) { excluded.base++; continue }
  const [mode,type,oid,size] = info.split(/\s+/)
  check(/^100(644|755)$/.test(mode) && type==='blob' && +size<=limit,'Недопустимый объект '+p)
  files.set(p,{oid,source:'HEAD'})
}
const additions=list(['ls-files','--others','--exclude-standard','-z',...scope])
for (const p of additions) {
  if (allowed(p,false)) changes.add(p)
  else excluded.added++
}
for (const p of changes) {
  if (assets.has(p)) { excluded.pinnedOverrides++; continue }
  if (!files.has(p) && !allowed(p,false)) {
    if (tracked.has(p)) excluded.modified++
    else excluded.added++
    continue
  }
  const name = path.join(root,p)
  if (!fs.existsSync(name)) {
    if (tracked.has(p)) deleted.push(p)
    files.delete(p)
    continue
  }
  const st = fs.lstatSync(name)
  check(st.isFile() && st.size<=limit && fs.realpathSync.native(name)===name,'Проверьте путь '+p)
  files.set(p,{source:files.has(p)?'modified':'added',data:fs.readFileSync(name)})
}
const base = [...files.values()].filter(f=>f.oid)
for (let i=0;i<base.length;i+=1000) {
  const batch=base.slice(i,i+1000)
  const buf=git(['cat-file','--batch'],batch.map(x=>x.oid+'\n').join(''))
  let pos=0
  for(const f of batch) {
    const end=buf.indexOf(10,pos)
    const [oid,type,size]=buf.toString('ascii',pos,end).split(' ')
    check(oid===f.oid && type==='blob','Объект HEAD недоступен')
    f.data=buf.subarray(end+1,end+1+Number(size))
    pos=end+2+Number(size)
  }
}
for (const [p,oid] of assets) {
  const f=files.get(p)
  check(f?.oid===oid && createHash('sha1').update('blob '+f.data.length+'\0').update(f.data).digest('hex')===oid,
        'Не подтверждён ресурс HEAD: '+p)
}
const required=[
  'frontend/components/stores/Value539.tsx','frontend/scripts/test514.cjs','frontend/scripts/value544.cjs',
  ...['local509','needs519','owner529','value539'].flatMap(name=>
    ['.ts','.test.ts'].map(s=>'frontend/lib/native-finance/'+name+s)),
  'frontend/scripts/test_conflict454.py','frontend/scripts/test_snapshot508.py',
  'backend/tests/test_forms459.py','backend/tests/test_intake464.py',
  ...['revision474','validation484','ux494'].map(s=>'frontend/lib/native-finance/'+s+'.test.ts'),
  'frontend/scripts/host449.py','frontend/scripts/test_host449.py',
  'frontend/scripts/history389.py','frontend/scripts/test_history389.py','frontend/scripts/inventory329.cjs',
  'backend/tests/test_detect409.py','backend/tests/test_scale441.py','backend/tests/test_bulk410.py',
  ...additions.filter(p=>/^(?:backend\/(?:tests|tasks\/native_finance)\/[\w.-]+\.py|frontend\/(?:scripts|components\/stores|lib\/native-finance)\/[\w.-]+\.(?:py|[cm]?[jt]sx?))$/.test(p)),
  'frontend/lib/native-finance/reference388/report.js',
  'backend/tasks/native_finance/forms219.py','backend/tasks/native_finance/native_intake.py',
  'backend/tasks/native_finance/xlsx.py','backend/tests/forms219.py','backend/tests/test_forms219.py',
  'backend/tests/test_forms224.py','backend/tests/test_mass85.py','backend/tests/test_mass83.py',
  'backend/tests/test_history203.py','backend/tests/test_selfservice.py','backend/requirements.lock',
  'frontend/components/stores/Seller62.tsx','frontend/components/stores/NativeFinancePreview.tsx',
  'frontend/package.json','frontend/package-lock.json','frontend/tsconfig.json',
  ...['gate339.ts','gate339.test.ts','journey371.test.ts','journey376.test.ts'].map(s=>'frontend/lib/native-finance/'+s),
  ...['smoke384.cjs','test_session369.py','test_archive209.py','test_archive214.py',
      'journey.py','journey.cjs','archive209.py','archive214.py','session369.py','seller62.py',
      'seller-desk.tsx','build-desk.cjs','candidate379.cjs'].map(s=>'frontend/scripts/'+s)
]
for(const p of required) check(files.has(p) && (p.endsWith('/__init__.py') || files.get(p).data.toString().trim()),'Нет зависимости: '+p)
const names=[...files.keys()].sort()
check(new Set(names.map(p=>p.toLowerCase())).size===names.length,'Конфликт имён')
const manifest=names.map(p=>{
  const {source,data}=files.get(p)
  if (assets.has(p)) return {path:p,source,oid:assets.get(p),bytes:data.length,sha256:hash(data)}
  check(!/[\x00-\x08\x0e-\x1f]/.test(data.toString()) && Buffer.from(data.toString()).equals(data),'Не текст UTF-8: '+p)
  if (/^frontend\/(?:components\/stores|lib\/native-finance|scripts)\//.test(p)) {
    for(const [,rel] of data.toString().matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)['"](\.\.?\/[^'"]+)['"]/g)){
      const inline=p.startsWith('frontend/scripts/') && /resolveDir:\s*(root|frontend)\b/.test(data.toString()) && rel.startsWith('./')
      const dep=path.posix.join(inline?'frontend':path.posix.dirname(p),rel)
      check(['','.ts','.tsx','.js','.cjs','/index.ts','/index.tsx'].some(ext=>files.has(dep+ext)),p+': нет '+rel)
    }
  }
  return {path:p,source,bytes:data.length,sha256:hash(data)}
})
const dest=fs.mkdtempSync(path.join(root,inventoryOnly?'inventory559-':'candidate379-'))
const dirs=new Set()
if(!inventoryOnly) for(const row of manifest) {
  const name=path.join(dest,row.path)
  const dir=path.dirname(name)
  if(!dirs.has(dir)) { fs.mkdirSync(dir,{recursive:true}); dirs.add(dir) }
  fs.writeFileSync(name,files.get(row.path).data,{flag:'wx'})
  check(hash(fs.readFileSync(name))===row.sha256,'Ошибка проверки '+row.path)
}
const wave=names.filter(p=>nextWave.test(p)||/(?:449|4[5-9]\d|50[0-8])(?:\.test)?\.(?:[cm]?[jt]sx?|py)$/.test(p))
const inventory={scope:['frontend','backend'],head,
  modified:names.filter(p=>changes.has(p)&&tracked.has(p)&&!assets.has(p)),
  added:names.filter(p=>!tracked.has(p)),deleted:deleted.sort(),
  wave509:wave.filter(p=>nextWave.test(p)),excluded,
  policy:'HEAD и разрешённые исходники. Только четыре закреплённых ресурса HEAD. Имена исключённых файлов скрыты; игнорируемые Git пути не учитываются.'}
const json=JSON.stringify({head,wave,files:manifest,inventory},null,2)+'\n'
fs.writeFileSync(path.join(dest,'manifest.json'),json,{flag:'wx'})
console.log({dest,head,count:names.length,sha256:hash(json)})
module.exports={dest,head,manifestHash:hash(json),allowed,assets:new Map(assets),inventoryOnly}
