import {useState} from 'react'
import type {PulseLine,PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'

export function requestText(market:string,periods:string[],line:PulseLine){
 if(!line.ref.trim()||periods.length!==2||![line.before,line.after].every(Number.isSafeInteger))return ''
 const [before,after]=periods
 const window=line.basis[0]==='matched'?'Сопоставлены первые '+line.basis[1]+' дн. каждого периода.':''
 const delta=line.points.length?'Изменение: '+rub(BigInt(line.after)-BigInt(line.before),true)+'. '+window:'Периоды несопоставимы. Прошу проверить начисления отдельно.'
 const ask=line.key==='delivery'?'Уточните число операций и тарифы прямой и обратной доставки.':'Уточните состав списаний за продвижение и какие сторно уже учтены.'
 return ['Здравствуйте! Помогите сверить начисления '+market+' по статье «'+line.title+'».',
   before+' — '+rub(BigInt(line.before)),after+' — '+rub(BigInt(line.after)),delta.trim(),
   'Источники для проверки: '+line.ref,ask,'Прошу пояснить расчёт и указать номера корректировок, если они были.'].join('\n')
}

export function SupportDraft({shop,market}:{shop:PulseShop;market:string}){
 const options=shop.lines.filter(l=>requestText(market,shop.periods,l))
 const [key,select]=useState('')
 const [notice,setNotice]=useState('')
 if(!options.length)return null
 const line=options.find(l=>l.key===key)??options[0]
 const body=requestText(market,shop.periods,line)
 async function copy(){
   try{await navigator.clipboard.writeText(body);setNotice('Черновик скопирован')}
   catch{setNotice('Выделите текст и скопируйте вручную.')}
 }
 return <details className="mt-3 text-sm space-y-2" aria-label="Обращение по расходам">
   <summary className="cursor-pointer">Подготовить обращение в поддержку · {market}</summary>
   <p>Проверьте суммы и источники. Изменение расхода не означает ошибку. Пульт ничего не отправляет.</p>
   <select aria-label="Статья обращения" className="border rounded bg-transparent max-w-full" value={line.key} onChange={e=>{select(e.target.value);setNotice('')}}>
     {options.map(l=><option className="text-black" key={l.key} value={l.key}>{l.title}</option>)}
   </select>
   <textarea aria-label="Черновик обращения" className="block border rounded bg-transparent w-full p-2" rows={10} value={body} readOnly/>
   <button className="decision-tool" onClick={copy}>Скопировать черновик</button> <span role="status">{notice}</span>
 </details>
}
