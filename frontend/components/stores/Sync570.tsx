import {useEffect,useRef,useState} from 'react'
import {cloud570,flush389} from '../../lib/native-finance/history389'
import {import571} from '../../lib/native-finance/import571'
import {create570} from '../../lib/native-finance/server570'

type Row={value:string,revision:number}
function label(key:string){
  const [kind,...rest]=key.split(':')
  const parts=JSON.parse(rest.join(':'))
  const market=({ozon:'Ozon',wildberries:'WB',yandex:'Яндекс Маркет'} as Record<string,string>)[parts[1]]??parts[1]
  return ({owner239:'Расходы',cost82:'Себестоимость',forecast87:'Прогноз',choice148:'Решение'} as Record<string,string>)[kind]+' · '+[market,...parts.slice(parts[1]===parts[2]?3:2)].join(' · ')
}
export function Sync570({scopes,blocked}:{scopes:string,blocked:boolean}){
  const [notice,set]=useState(''),[keys,list]=useState<string[]>([]),[choice,select]=useState('')
  const [rows,show]=useState<Row[]>([]),[pending,ask]=useState(0)
  const request=useRef(0)
  const [moving,move]=useState(false),[report,reportMove]=useState('')
  async function transfer(){
    if(moving||blocked)return
    move(true)
    try{
      await flush389()
      // Separate writer: local import must never advance the open editor's revision.
      const writer=create570()
      const known=new Set(Object.keys(await writer.bridge()))
      const {imported,skipped,failed}=await import571(scopes.split(':').filter(Boolean),writer.bridge,known)
      reportMove('Добавлено: '+imported+' · пропущено: '+skipped+' · ошибок: '+failed)
    }catch{reportMove('Перенос не завершён. Проверьте доступ к истории и повторите.')}
    finally{move(false)}
  }
  useEffect(()=>{
    if(!cloud570||!scopes||blocked)return
    let alive=true,busy=false,dirty=false
    const input=()=>{dirty=true}
    const saved=(e:Event)=>{if(!(e as CustomEvent).detail)dirty=false}
    const check=async()=>{
      if(busy||document.hidden)return
      busy=true
      try{
        await flush389()
        if(!alive)return
        const changed=await cloud570!.poll()
        if(!alive)return
        if(changed){
          if(dirty||document.querySelector('[data-sync570] details[open]')||document.activeElement?.matches('input,textarea,select')){
            set('История на сервере обновилась. Перед сохранением сравните данные.')
          }else{
            window.location.reload()
          }
        }else set('')
      }catch{if(alive)set('Не удалось проверить обновления. Сверьте данные перед правкой.')}
      finally{busy=false}
    }
    const timer=setInterval(check,5000)
    document.addEventListener('input',input)
    window.addEventListener('archive389',saved)
    return ()=>{alive=false;clearInterval(timer);document.removeEventListener('input',input);window.removeEventListener('archive389',saved)}
  },[scopes,blocked])
  if(!cloud570||!scopes)return null
  const get=async(k:string)=>{
    const ticket=++request.current
    select(k);show([]);ask(0)
    if(!k)return
    try{await flush389();const data=await cloud570!.versions(k);if(ticket===request.current)show([...data].sort((a,b)=>b.revision-a.revision))}
    catch{set('История недоступна. Обновите страницу.')}
  }
  return <div data-sync570>
    <style>{`
      [data-sync570] summary {font-weight:600;cursor:pointer}
      [data-sync570] details[open],[data-sync570] [role=status]{border:1px solid #ad9c793f;padding:14px;border-radius:12px}
      [data-sync570] details[open] summary{margin-bottom:12px}
      [data-sync570] select,[data-sync570] button{border:1px solid #aa956967;padding:7px 12px;border-radius:9px;color:inherit;background:transparent;cursor:pointer}
      [data-sync570] option{color:CanvasText;background:Canvas}
      [data-sync570] p,[data-sync570] details>div{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #ad9c7930}
      [data-sync570] button:first-of-type{margin-left:auto;background:#bb9b5420}
    `}</style>
    {notice&&<p role="status">{notice} <button onClick={()=>location.reload()}>Обновить</button></p>}
    <details onToggle={e=>{
      if(!e.currentTarget.open){void get('');return}
      const visible=Object.keys(localStorage).filter(k=>{try{return /^(cost82|owner239|forecast87|choice148):/.test(k)&&scopes.split(':').includes(JSON.parse(k.slice(k.indexOf(':')+1))[0])}catch{return false}})
      list(visible);void get(visible.find(k=>k.startsWith('owner239:'))||visible[0]||'')
    }}>
      <summary>Финансовая история · версии и восстановление</summary>
      <div>
        <span>Перенести расчёты с этого устройства в свой аккаунт. Уже сохранённые суммы не заменятся.</span>
        <button disabled={moving||blocked} onClick={transfer}>{moving?'Переносим…':'Перенести из браузера'}</button>
      </div>
      {report&&<p data-transfer571>{report}<button onClick={()=>location.reload()}>Открыть обновлённую историю</button></p>}
      {!keys.length?<p>Нет сохранённых расчётов.</p>:<select aria-label="Сохранённый расчёт" value={choice} onChange={e=>void get(e.target.value)} style={{maxWidth:'100%'}}>{keys.map(k=><option key={k} value={k}>{label(k)}</option>)}</select>}
      {rows.map(({revision,value},i)=><p key={revision}>
        Версия {revision} · {choice.startsWith('owner239:')?['Налоги','Постоянные','Прочие'].map((n,j)=>n+': '+JSON.parse(value)[j]+' ₽').join(' · '):'Сохранённый расчёт'}
        {!i?' · текущая':!blocked&&<button onClick={()=>ask(revision)}>Восстановить версию {revision}</button>}
      </p>)}
      {!!pending&& !blocked&&<div>Версия {pending} станет новой записью. Предыдущие сохранятся.
        <button onClick={async()=>{try{await flush389();await cloud570!.restore(choice,pending);location.reload()}catch{ask(0);set('Не восстановлено. Обновите историю и сверьте изменения.')}}}>Подтвердить восстановление</button>
        <button onClick={()=>ask(0)}>Отмена</button>
      </div>}
    </details>
  </div>
}

