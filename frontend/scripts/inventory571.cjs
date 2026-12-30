'use strict'
// Run with node frontend/scripts/inventory571.cjs. JSON on stdout; no staging or copying.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '../..')
const sha = value => createHash('sha256').update(value).digest('hex')
const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
  cwd: root, encoding: 'utf8', maxBuffer: 16 << 20, stdio: ['ignore','pipe','pipe'],
  env: {...process.env, GIT_NO_LAZY_FETCH:'1', GIT_TERMINAL_PROMPT:'0'}
})
const paths = (...args) => git(...args).split('\0').filter(Boolean)
const allow = new Map()
function add(role, dir, names) {
  for (const name of names.split(/\s+/)) allow.set(dir + '/' + name, role)
}
add('runtime','backend/finance569','__init__.py archive209.py session369.py check570.py pg570.py routes570.py migrate570.py')
add('integration','backend','main.py config.py')
add('runtime','frontend/lib/native-finance','server570.ts import571.ts local509.ts history389.ts')
add('integration','frontend/lib','session.ts')
add('integration','frontend/components/stores','Seller62.tsx Sync570.tsx')
add('test','backend/tests','accept570.py test_check570.py test_devices569.py test_mass87.py')
add('test','backend/finance569','history389.py service.py')
add('test','frontend/scripts','journey.cjs journey.py pg570.py profiles570.py inventory571.cjs')
add('test','frontend/lib/native-finance','history389.test.ts')
add('docs','docs','finance570.md')
add('test','backend/tests','multi571.py')
add('migration','backend/alembic/versions','fhh1a2b3c4d01_finance_history570.py')
add('test','frontend/scripts','backup571.py schema571.py')
add('runtime','backend/finance569','host449.py')
const optional = [
  'frontend/lib/native-finance/import571.test.ts','frontend/lib/native-finance/server570.test.ts',
  'frontend/scripts/profiles571.py','frontend/scripts/pg571.py','backend/tests/test_routes570.py',
  'backend/tests/test_routes571.py','docs/finance571.md'
]
for (const file of optional) if (fs.existsSync(path.join(root,file)))
  allow.set(file, file.startsWith('docs/') ? 'docs' : 'test')

function inventory() {
  if (process.env.GIT_DIR || process.env.GIT_WORK_TREE || process.env.GIT_INDEX_FILE ||
      fs.realpathSync(git('rev-parse','--show-toplevel').trim()) !== fs.realpathSync(root))
    throw Error('Wrong worktree')
  const base = git('rev-parse','--verify','HEAD').trim()
  const blockers = new Set()
  // Optional verified predecessor: its artifacts remain outside the candidate.
  const prior=new Map()
  if(process.argv.includes('--with568')){
    const raw=fs.readFileSync(path.join(root,'candidate379-pLSr4W','manifest.json'))
    if(sha(raw)!=='586bd9597bce1a531f1838c9d108612657fe21d961ba779510ead60b48418412')throw Error('Unknown predecessor')
    const manifest=JSON.parse(raw)
    if(manifest.head!==base)throw Error('Wrong predecessor')
    for(const f of manifest.files)if(!allow.has(f.path))prior.set(f.path,f)
  }
  const files = [...allow.keys()].sort()
  const dirs = ['backend','frontend','docs']
  const tracked = new Set(paths('ls-tree','-rz','--name-only',base,'--',...dirs))
  const visible = new Set(paths('ls-files','-z','--cached','--others','--exclude-standard','--',...dirs))
  for (const file of new Set([...visible,...tracked])) {
    if (/(?:^|\/)[^/]*57[01](?:\.test)?\.(?:tsx?|py|cjs|js|md)$/i.test(file) &&
        !allow.has(file) && !/(?:^|\/)(?:output|node_modules|dist|build|\.next|fixtures|data)\//.test(file))
      blockers.add('Вне списка: '+file)
  }
  const whole = []
  const unmanaged = new Set()
  for (const file of files) {
    const full = path.join(root,file)
    if (!visible.has(file) || !fs.existsSync(full)) {
      blockers.add('Нет файла или исключён Git: '+file)
      continue
    }
    const stat = fs.lstatSync(full)
    if (!stat.isFile() || stat.nlink !== 1 || fs.realpathSync(full) !== path.join(fs.realpathSync(root),file) ||
        stat.size > 2*1024*1024) {
      blockers.add('Небезопасный путь или размер: '+file)
      continue
    }
    const data = fs.readFileSync(full)
    const source = new TextDecoder('utf-8',{fatal:true}).decode(data)
    if (data.includes(0) || /-----BEGIN [\w ]*PRIVATE KEY-----|(?:ghp_|github_pat_)[a-zA-Z0-9_]{30,}|AKIA[A-Z0-9]{16}|(?:postgres(?:ql)?(?:\+asyncpg)?|https?):\/\/[^/\s:@]+:[^/\s@{}]+@/.test(source)) {
      blockers.add('Двоичные данные или возможный секрет: '+file)
      continue
    }
    if (/\.[cm]?[jt]sx?$/.test(file)) {
      for (const [,spec] of source.matchAll(/\b(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"](\.[^'"]+|@\/[^'"]+)['"]/g)) {
        const from=file==='frontend/scripts/journey.cjs' && /^\.\/(app|lib)\//.test(spec)?'frontend':path.posix.dirname(file)
        const name = spec.startsWith('@/') ? 'frontend/'+spec.slice(2) : path.posix.join(from,spec)
        if (!['','.ts','.tsx','.js','/index.ts','/index.tsx'].some(ext=>allow.has(name+ext)||tracked.has(name+ext)||prior.has(name+ext)))
          unmanaged.add(name)
      }
    }
    whole.push({file,role:allow.get(file),bytes:data.length,sha256:sha(data)})
  }
  if (unmanaged.size) blockers.add('Прямые импорты не покрыты HEAD и списком кандидата')
  const safe = whole.map(row=>row.file)
  const changed = (...opts) => safe.length ? paths('diff','--no-ext-diff','--no-textconv','--no-renames',
    '--name-only','-z',...opts,'--',...safe) : []
  const modified = new Set(changed(base))
  const delta = whole.filter(row=>!tracked.has(row.file)||modified.has(row.file))
    .map(row=>({...row,change:tracked.has(row.file)?'M':'A'}))
  const staged = changed('--cached',base)
  if (staged.length) blockers.add('Есть индексированные изменения в выбранных файлах — сверить перед сборкой')
  if (!delta.length) blockers.add('Пустая дельта')
  if (git('rev-parse','HEAD').trim() !== base) blockers.add('HEAD изменился во время проверки')
  const report = {
    base, blockers:[...blockers].sort(), staged, missingDirectImports:[...unmanaged].sort(),
    scope:'Только разрешённые исходники. Не весь репозиторий и не автономная сборка. Проверка импортов TS/JS прямая, не транзитивная.',
    delta:{description:'Изменения относительно HEAD, включая новые файлы. Хеши полных рабочих файлов, не патча.',
      sha256:sha(JSON.stringify({base,delta})), files:delta},
    whole:{description:'Весь проверенный список, включая неизменённые зависимости.',
      sha256:sha(JSON.stringify(whole)), files:whole},
    candidate: blockers.size ? null : sha(JSON.stringify({base,whole,delta}))
  }
  if(process.argv.includes('--save')){
    const dir=fs.mkdtempSync(path.join(root,'output','inventory571-'))
    if(prior.size&&!blockers.size){
      report.basis=[...prior.values()]
      for(const row of [...report.basis,...whole]){
        const from=prior.has(row.path)?path.join(root,'candidate379-pLSr4W',row.path):path.join(root,row.file)
        const dest=path.join(dir,'source',row.path||row.file)
        const bytes=fs.readFileSync(from)
        if(!dest.startsWith(dir+path.sep)||sha(bytes)!==row.sha256)throw Error('Dependency mismatch')
        fs.mkdirSync(path.dirname(dest),{recursive:true})
        fs.writeFileSync(dest,bytes,{flag:'wx'})
      }
      report.candidate=sha(JSON.stringify({base,whole,basis:report.basis}))
      console.log('Verified sources:',report.basis.length+whole.length)
    }
    fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(report,null,2),{flag:'wx'})
    console.log(dir,report.blockers,report.missingDirectImports.length,whole.length,delta.length)
  }else console.log(JSON.stringify(report,null,2))
  if (blockers.size) process.exitCode = 1
}
try { inventory() } catch (e) {
  console.error(e.code||e.message,e.stack.split('\n')[1])
  console.error('Манифест не создан: проверьте корень Git, доступ к исходникам и кодировку UTF-8.')
  process.exitCode = 2
}
