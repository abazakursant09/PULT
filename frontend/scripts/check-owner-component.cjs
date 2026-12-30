const assert=require('node:assert/strict')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {JSDOM}=require('jsdom')
const dom=new JSDOM('<div></div>',{url:'http://localhost/'})
for(const k of ['window','document','HTMLElement','Node','File'])global[k]=dom.window[k]
const React=require('react')
const {render,fireEvent,cleanup,waitFor}=require('@testing-library/react')
const backend=path.resolve(__dirname,'../../backend')
const fixtures=JSON.parse(execFileSync(process.env.PULT_TEST_PYTHON||'python',['-B','-c',`
import base64, json, sys, tempfile
from pathlib import Path
sys.path.insert(0,'tests')
from test_owner_portfolio import case, reviewed_portfolio
with tempfile.TemporaryDirectory() as tmp:
    bundles,snapshots,funds=case(Path(tmp))
    data=reviewed_portfolio(bundles,snapshots,funds)
    print(json.dumps({dict(wildberries='wb',ozon='ozon',yandex='ym')[m]:
        dict(market=m,shop=s,files=[base64.b64encode(f).decode() for f in files],result=data[m])
        for m,s,files,_,_ in bundles},default=str))
`],{cwd:backend,env:{...process.env,PYTHONPATH:backend},encoding:'utf8',maxBuffer:8*1024*1024}))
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
  global.mockPreview={availability:async id=>({enabled:true,intakeRequired:true,market:fixtures[id].market,externalStoreId:fixtures[id].shop}),
    analyze:async(id,files)=>{if(files[0].name==='bad.xlsx')throw Error('Отчёт отклонён');return fixtures[id].result}}
  new Function('module','exports','require',outputFiles[0].text)(box,box.exports,require)
  for(const [id,pct] of Object.entries({wb:'+87,50%',ozon:'+12,05%',ym:'+60,00%'})){
    const view=render(React.createElement(box.exports.default,{storeId:id}))
    const button=await view.findByText('Сверить XLSX')
    const file=view.container.querySelector('[type=file]')
    const select=async name=>{
      const files=fixtures[id].files.map((encoded,i)=>{
        const bytes=Buffer.from(encoded,'base64')
        const book=new File([bytes],i?i+'.xlsx':name)
        book.arrayBuffer=async()=>Uint8Array.from(bytes).buffer
        return book
      })
      fireEvent.change(file,{target:{files}})
      await view.findByText('Куда отправить отчёты')
      const confirm=view.container.querySelector('[data-confirm72]')
      if(confirm){assert(button.disabled);fireEvent.click(confirm)}
      await waitFor(()=>assert(!button.disabled))
    }
    const dates=view.container.querySelectorAll('[type=date]')
    fixtures[id].result.intake.periods.flatMap(s=>s.split('/')).forEach((value,i)=>fireEvent.change(dates[i],{target:{value}}))
    fireEvent.change(file,{target:{files:[new File([],'empty.xlsx')]}})
    await view.findByText('Выберите непустые книги XLSX.')
    assert(button.disabled)
    await select('sample.xlsx');fireEvent.click(button)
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
    await select('bad.xlsx')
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
