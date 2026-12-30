import {useEffect,useState} from 'react'
import {parse85} from '@/lib/native-finance/budget85'
import {read85,fields85} from '@/lib/native-finance/plan85'

const labels=['Деньги сейчас','Обязательные платежи','На возвраты','Неприкосновенный запас']
export function Limit85({scope,reset}:{scope:string;reset:()=>void}){
  const [values,set]=useState(['','','',''])
  const [note,tell]=useState('')
  useEffect(()=>{
    try{
      const saved=read85(scope,window.localStorage)
      if(saved)set(fields85.map(k=>String(saved[k]/100n)+','+String(saved[k]%100n).padStart(2,'0')))
    }catch{tell('Нет доступа к памяти браузера.')}
  },[scope])
  function save(clear=false){
    if(!scope){tell('Сначала загрузите отчёты магазина.');return}
    if(!clear&&values.some(s=>parse85(s)==null)){
      tell('Нужны четыре суммы в рублях с точностью до копейки. Если расходов нет, укажите 0.');return
    }
    try{
      if(clear){window.localStorage.removeItem(scope);set(['','','',''])}
      else window.localStorage.setItem(scope,JSON.stringify(values))
      tell(clear?'План сброшен.':'Бюджет сохранён в этом браузере для этих магазинов и периодов.')
      reset()
      window.dispatchEvent(new Event('history241'))
    }catch{tell('Не удалось изменить бюджет. Проверьте доступ к памяти браузера.')}
  }
  return <div data-limit85 className="space-y-2">
    <div className="flex flex-wrap gap-3 items-end">
      {labels.map((label,i)=><label key={label} className="s61hint">{label}, ₽<br/>
        <input aria-label={label} className="decision-tool w-36" inputMode="decimal" value={values[i]} onChange={e=>{
          set(values.map((v,j)=>j===i?e.target.value:v));tell('Изменения не применены. Ниже — предыдущий расчёт.')
        }}/>
      </label>)}
      <button className="decision-tool" type="button" onClick={()=>save()}>Распределить</button>
      <button className="underline" type="button" onClick={()=>save(true)}>Сбросить бюджет</button>
    </div>
    <div className="s61hint" role="status">{note||'Укажите суммы без пересечений. Включите в платежи известные расходы на поставку. Все четыре поля обязательны.'}</div>
  </div>
}
