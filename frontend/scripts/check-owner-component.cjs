const assert=require('node:assert/strict')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {JSDOM}=require('jsdom')
const dom=new JSDOM('<div></div>',{url:'http://localhost/'})
for(const k of ['window','document','HTMLElement','Node','File'])global[k]=dom.window[k]
const React=require('react')
const {render,fireEvent,cleanup}=require('@testing-library/react')
const backend=path.resolve(__dirname,'../../backend')
const results=JSON.parse(execFileSync(process.env.PULT_TEST_PYTHON||'python',['-B','tests/test_owner_portfolio.py'],{
  cwd:backend,env:{...process.env,PYTHONPATH:backend},encoding:'utf8'}))
async function run(){
  const {outputFiles}=await require('esbuild').build({
    entryPoints:[path.resolve(__dirname,'../components/stores/NativeFinancePreview.tsx')],
    platform:'node',bundle:true,jsx:'automatic',write:false,external:['react','react/*'],
    plugins:[{name:'offline',setup(build){
      build.onResolve({filter:/^@\/lib\/api$/},()=>({path:'mock',namespace:'offline'}))
      build.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:
        'export const api={nativeFinancePreview:globalThis.mockPreview}; export const nativeIntakeDocumentReview=()=>undefined'}))
    }}]})
  const box={exports:{}}
  global.mockPreview={availability:async()=>({enabled:true,intakeRequired:true}),
    analyze:async(id,files)=>{if(files[0].name==='bad.xlsx')throw Error('Отчёт отклонён');return results[id]}}
  new Function('module','exports','require',outputFiles[0].text)(box,box.exports,require)
  for(const [id,pct] of Object.entries({wb:'+87,50%',ozon:'+12,05%',ym:'+60,00%'})){
    const view=render(React.createElement(box.exports.default,{storeId:id}))
    const button=await view.findByText('Сверить XLSX')
    const file=view.container.querySelector('[type=file]')
    const select=name=>fireEvent.change(file,{target:{files:[new File([],name)]}})
    const dates=view.container.querySelectorAll('[type=date]')
    results[id].intake.periods.flatMap(s=>s.split('/')).forEach((value,i)=>fireEvent.change(dates[i],{target:{value}}))
    select('sample.xlsx');fireEvent.click(button)
    await view.findByText('Как изменились расходы на доставку')
    assert(view.container.textContent.includes(pct))
    assert(view.container.textContent.includes('Под риском 1 шт.'))
    for(const text of ['Везти 4 шт.','Везти 2 шт.','Не отправлять','18,00 ₽','8,00 ₽','8 → 6 → 7 → 9 → 7','Тестовая группа']){
      assert(view.container.textContent.includes(text),text)
    }
    let printed=false
    window.print=()=>{printed=true}
    fireEvent.click(view.getByText('Печать страницы / PDF'))
    assert(printed)
    select('bad.xlsx')
    assert(!view.queryByText('План поставок на следующую неделю'))
    assert(!view.container.textContent.includes(pct))
    fireEvent.click(button)
    await view.findByText('Отчёт отклонён')
    assert(!view.queryByText('Скачать сверку CSV'))
    cleanup()
    console.log(id,'render and replacement OK')
  }
}
run().catch(e=>{console.error(e.message.slice(0,350));process.exitCode=1})
