'use strict'

// Static inventory only: no seller modules, tests or application code are executed.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const esbuild = require('esbuild')
const ts = require('typescript')
const frontend = path.resolve(__dirname, '..')
const root = path.dirname(frontend)
const reportFile = path.join(root, 'output', 'inventory329.json')
const lib = 'lib/native-finance/'
const stores = 'components/stores/'
const slash = s => s.replaceAll('\\', '/')
const sorted = xs => [...new Set(xs)].sort()
const test = f => /\.(test|spec)\.tsx?$/.test(f)
function files(dir) {
  return fs.readdirSync(path.join(frontend,dir), {recursive:true,withFileTypes:true})
    .filter(f => f.isFile() && /\.tsx?$/.test(f.name))
    .map(f => slash(path.relative(frontend,path.join(f.parentPath,f.name)))).sort()
}
const all = files(lib)
const modules = all.filter(f=>!test(f))
const tests = all.filter(test)
const entries = files(stores).filter(f=>f.endsWith('.tsx') && !test(f))
const main = ['Seller62','Home236','PulseHome','Board250'].map(k=>stores+k+'.tsx')
for (const f of main) if (!entries.includes(f)) throw Error('Нет точки входа: '+f)

const options = {absWorkingDir:frontend,tsconfig:'tsconfig.json',bundle:true,write:false,
  metafile:true,packages:'external',platform:'browser',treeShaking:true,logLevel:'silent',
  outdir:'inventory329-memory',outbase:'.',loader:{'.css':'empty','.svg':'empty'}}
// No splitting: each entry gets its own tree-shaken module set.
const {inputs,outputs} = esbuild.buildSync({...options,entryPoints:entries}).metafile
const native = new Set(modules)
const active = new Set(), needed = new Set(), parents = new Map(), links = new Map()
function add(map,key,value) {
  if (!map.has(key)) map.set(key,new Set())
  map.get(key).add(value)
}
const reach = {}
for (const out of Object.values(outputs)) {
  const entry = out.entryPoint
  if (!entries.includes(entry)) continue
  const included = new Set(Object.keys(out.inputs).filter(f=>out.inputs[f].bytesInOutput>0))
  const seen = new Set()
  function visit(f) {
    if (seen.has(f) || !inputs[f]) return
    seen.add(f)
    for (const i of inputs[f].imports) if (!i.external) visit(i.path)
  }
  visit(entry)
  const runtime = sorted([...included].filter(f=>native.has(f)))
  const graph = sorted([...seen].filter(f=>native.has(f)))
  if (!graph.length && !main.includes(entry)) continue
  for (const f of seen) needed.add(f)
  for (const f of runtime) {
    active.add(f)
    add(links,f,entry)
  }
  for (const f of included) for (const i of inputs[f]?.imports ?? []) {
    if (!i.external && native.has(i.path) && included.has(i.path)) add(parents,i.path,f)
  }
  reach[entry] = {inputs:graph.length,runtime:runtime.length,
    removed:graph.filter(f=>!included.has(f)),modules:runtime}
}
for (const f of main) if (!reach[f]) throw Error('Нет результата сборки: '+f)

// Type-only definitions are not missing runtime features. Track local type
// dependencies as well: esbuild removes them even when tsc needs the file.
const imports = new Map(), testLinks = new Map(), definitions = new Set()
const known = new Set([...all,...entries,...needed])
function resolve(file,spec) {
  const base = spec.startsWith('@/') ? spec.slice(2) :
    spec.startsWith('.') ? path.posix.join(path.posix.dirname(file),spec) : ''
  return base && [base,base+'.ts',base+'.tsx',base+'/index.ts',base+'/index.tsx'].find(f=>known.has(f))
}
for (const f of sorted([...all,...entries])) {
  const code = fs.readFileSync(path.join(frontend,f),'utf8')
  const ast = ts.createSourceFile(f,code,ts.ScriptTarget.Latest,false)
  if (native.has(f) && ast.statements.every(s=>ts.isImportDeclaration(s) ||
    ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) ||
    (ts.isExportDeclaration(s) && s.isTypeOnly) || ts.isEmptyStatement(s))) definitions.add(f)
  function scan(node) {
    const spec = node.moduleSpecifier ?? (ts.isImportTypeNode(node) ? node.argument.literal :
      ts.isCallExpression(node) && node.expression.kind===ts.SyntaxKind.ImportKeyword ? node.arguments[0] : null)
    if (spec && ts.isStringLiteral(spec)) {
      const dest = resolve(f,spec.text)
      if (dest) {
        add(imports,f,dest)
        if (test(f) && native.has(dest)) add(testLinks,dest,f)
      }
    }
    ts.forEachChild(node,scan)
  }
  scan(ast)
}
const closure = seeds => {
  const result = new Set(seeds)
  for (const f of result) for (const dep of imports.get(f) ?? []) result.add(dep)
  return result
}
const linkedTests = closure(tests)
const inactive = modules.filter(f=>!active.has(f) && !definitions.has(f))
const matched = tests.filter(f=>native.has(f.replace(/\.(test|spec)\./,'.')))
const fanIn = sorted(parents.keys()).filter(f=>parents.get(f).size>1)
  .map(f=>({file:f,count:parents.get(f).size,importers:sorted(parents.get(f))}))
  .sort((a,b)=>b.count-a.count)
const repeated = sorted(links.keys()).filter(f=>links.get(f).size>1)
  .map(f=>({file:f,entries:sorted(links.get(f))}))

// Read only the isolated index. Never consult an enclosing checkout.
if (!fs.existsSync(path.join(root,'.git'))) throw Error('Нет локального индекса Git')
const gitFiles = (...flags) => new Set(execFileSync('git',
  ['--no-optional-locks','-c','core.excludesFile='+ (process.platform==='win32'?'NUL':'/dev/null'),'ls-files','-z',...flags,'--','frontend/lib/native-finance',
    'frontend/components/stores','frontend/scripts/inventory329.cjs','frontend/tsconfig.json'],
  {cwd:root,encoding:'utf8',maxBuffer:8*1024*1024}).split('\0').filter(Boolean))
const indexed = gitFiles('--cached')
const untracked = gitFiles('--others','--exclude-standard')
const scoped = f=>f.startsWith(lib)||f.startsWith(stores)
const missing = list=>sorted([...list].filter(scoped).map(f=>'frontend/'+f).filter(f=>!indexed.has(f)))
const required = closure(needed)
const notIndexed = missing(required)
const report = {
  schema:1,esbuild:esbuild.version,typescript:ts.version,
  methodology:'Пути сборки от frontend/. Входы TSX проверены отдельно. runtime — положительный bytesInOutput. Импорт не доказывает вызов или доступность экрана. Связи тестов статические, включая типы. Git — пути от корня.',
  counts:{entries:entries.length,linkedEntries:Object.keys(reach).length,modules:modules.length,
    definitions:definitions.size,tests:tests.length,matchingTests:matched.length,
    runtime:active.size,unlinkedCandidates:inactive.length,fanIn:fanIn.length,
    multipleEntries:repeated.length,neededNotIndexed:notIndexed.length},
  main,entries:reach,definitions:sorted(definitions),runtime:sorted(active),
  review334:['buy67','focus69','risk207','queue62','wb-promo-variance'].map(name=>{
    const file=lib+name+'.ts'
    return {file,runtime:active.has(file),parents:sorted(parents.get(file)??[]),
      directTests:sorted(testLinks.get(file)??[])}
  }),
  tests:{files:tests,withoutNamesake:tests.filter(f=>!matched.includes(f)),
    direct:Object.fromEntries(sorted(testLinks.keys()).map(f=>[f,sorted(testLinks.get(f))])),
    runtimeWithoutDirectTest:sorted(active).filter(f=>!testLinks.has(f))},
  unlinkedCandidates:inactive.map(file=>({file,buildInput:needed.has(file),linkedToTests:linkedTests.has(file)})),
  fanIn,multipleEntries:repeated,
  git:{neededUntracked:notIndexed.filter(f=>untracked.has(f)),neededIgnored:notIndexed.filter(f=>!untracked.has(f)),
    runtimeNotIndexed:missing(active),testsNotIndexed:missing(tests),inventoryTracked:indexed.has('frontend/scripts/inventory329.cjs')},
}
if (active.size+definitions.size+inactive.length!==modules.length) throw Error('Проверьте классификацию модулей')
fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n','utf8')
console.log(JSON.stringify(report.counts))
for (const f of main) console.log(f,reach[f].inputs,reach[f].runtime)
