import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import {priority359} from '@/lib/native-finance/priority359'
import type {Insight} from '@/lib/native-finance/types250'
type Section={name:string;rows:Insight[]}
const labels={fact:'Факт',model:'Сценарий',check:'К проверке',hold:'Нужны данные'}
function text(detail:string,limit=175){
 const v=detail.split(' Источник: ')[0].replace(/(\d{4})-(\d\d)-(\d\d)/g,'$3.$2.$1').replace(/(\.\d{4})\//g,'$1 – ')
 return v.length>limit?v.slice(0,limit-1).replace(/\s+\S*$/,'')+'…':v
}
function source(row:Insight){
 const refs=row.detail.split(' Источник: ')[1]?.trim()
 return refs ? <div className="source268">Источник: {text(refs,110)}</div> : null
}
type Entry268=[string,Insight|undefined]
const instruction=(s:string)=>s.trim().replace(/\s+/g,' ').replace(/[.!]+$/,'')

function printRows(first:Insight|undefined,selection:Entry268[]){
 const holds=new Map<string,{action:string;labels:Set<string>;periods:Set<string>;refs:Set<string>}>()
 const rows:Entry268[]=[]
 const priority=first&&instruction(first.action)
 for(const [label,c] of selection){
  if(!c||c===first)continue
  if(c.status!=='hold'){
   rows.push([label,c])
   continue
  }
  const action=c.action.trim()||c.title
  const key=instruction(action)
  const group=holds.get(key)??{action,labels:new Set<string>(),periods:new Set<string>(),refs:new Set<string>()}
  group.labels.add(label+(c.sku?' · SKU '+c.sku:''))
  const [reason,...sources]=c.detail.split(' Источник: ')
  for(const span of reason.match(/\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d/g)??[])group.periods.add(span)
  for(const ref of sources.join('; ').split('; '))if(ref.trim())group.refs.add(ref.trim())
  holds.set(key,group)
 }
 // priority359 can return a rewritten copy. Keep its wording and all linked evidence.
 const shared=priority?holds.get(priority):undefined
 if(shared&&priority){
  holds.delete(priority)
  for(const ref of first!.detail.split(' Источник: ').slice(1).join('; ').split('; '))if(ref.trim())shared.refs.add(ref.trim())
 }
 return {rows,shared,holds:[...holds.values()]}
}

function evidence(group:NonNullable<ReturnType<typeof printRows>['shared']>){
 return <>
  {group.periods.size>0&&<div>{text([...group.periods].join('; '))}</div>}
  {group.refs.size>0&&<div className="source268">Источник: {[...group.refs].join('; ')}</div>}
 </>
}
export function Print268({sections,name,store}:{sections:Section[];name:(id:string)=>string;store:string}){
 const [ready,setReady]=useState(false)
 useEffect(()=>setReady(true),[])
 if(!ready)return null
 const stores=sections[131].rows.filter(r=>r.store&&(!store||r.store===store))
 if(!stores.length)return null
 return <>
   <button type="button" data-print268 className="decision-tool" onClick={()=>{
     document.body.classList.add('printing268')
     try{window.print()}finally{document.body.classList.remove('printing268')}
   }}>Отчёт в PDF</button>
   {createPortal(<div id="report268">
    <style>{`
    #report268{display:none}
    @media print{
     @page{size:A4;margin:0}
     body.printing268,html:has(body.printing268){margin:0!important;padding:0!important;overflow:visible!important;height:auto!important;background:white!important}
     body.printing268 > :not(#report268){display:none!important}
     body.printing268 #report268{display:block!important;color:#212420;background:white;font:10pt/1.4 Arial,sans-serif;print-color-adjust:exact}
     #report268 *{box-sizing:border-box;color:inherit;letter-spacing:normal}
     #report268 .sheet268{width:210mm;height:296mm;padding:12mm 14mm;break-after:page;position:relative;overflow-wrap:anywhere;overflow:hidden}
     #report268 .sheet268:last-child{break-after:auto}
     #report268 .tag268{display:flex;justify-content:space-between;font-size:9pt;color:#725624;letter-spacing:1pt;font-weight:700}
     #report268 .heading268{font-size:18pt;font-weight:bold;margin:4mm 0 1mm}
     #report268 .metrics268{display:flex;margin:5mm 0 3mm;background:#f3f0e7;border-left:4px solid #a58c52;padding:4mm}
     #report268 .metrics268 div{width:50%}
     #report268 strong{display:block;font-size:16pt}
     #report268 .line268{padding:2mm 0;border-top:1px solid #dad8cd;break-inside:avoid}
     #report268 .source268{font-size:9pt;color:#5d605a;margin-top:1mm}
     #report268 .priority268{padding:3mm;background:#f4f6f5}
     #report268 b{display:block;margin-bottom:1mm;font-size:11pt}
     #report268 .foot268{margin-top:4mm;font-size:9pt;color:#5d605a}
    }
    `}</style>
    {stores.map((r,i)=>{
      const id=r.store!
      const row=(n:number)=>sections[n]?.rows.find(x=>x.store===id)
      const profits=sections[143]?.rows.filter(x=>x.store===id)??[]
      const profit=profits.length===1?profits[0]:undefined
      const first=priority359(sections,id)?.row
      const {rows,shared,holds}=printRows(first,[
       ['Состав расчёта',profit?.status==='fact'?profit:undefined],
       ['Удержания',row(144)],
       ['Полнота данных',row(137)],
       ['Точность прогноза',row(140)],
       ['Следующая выгрузка',row(141)]])
      return <div className="sheet268" key={id}>
       <div className="tag268"><span>ПУЛЬТ / ОТЧЁТ СОБСТВЕННИКА</span><span>{i+1} / {stores.length}</span></div>
       <div className="heading268">{text(name(id),68)}</div>
       <div>{text(r.detail).split(' · ')[0]} · Синтетические данные</div>
       <div className="metrics268">{[r,profit].map((c,j)=><div key={j}>{j?'После расходов собственника':'Вклад товаров'}<strong>{c?.status==='fact'&&c.amount!=null?rub(c.amount):'Нужны данные'}</strong></div>)}</div>
       <div className="line268 priority268">
        {first?<><b>Проверить первым · {labels[first.status]}{first.sku?' · SKU '+first.sku:''}</b>
          <b>{text(first.title,110)}{first.status==='model'&&first.amount!==null?' · '+rub(first.amount,true):''}</b>
          {instruction(first.action)!==instruction(first.title)&&<div>{text(first.action,420)}</div>}
          {shared?<><div>{[...shared.labels].join(' · ')}</div>{evidence(shared)}</>:source(first)}
        </>:<b>Приоритет не подтверждён. Сверьте данные магазина.</b>}
       </div>
       {holds.length>0&&<div className="line268">
        <b>Что нужно для сверки</b>
        {holds.map(g=><div key={g.action}>
         <div>{[...g.labels].join(' · ')}: {text(g.action,420)}</div>
         {evidence(g)}
        </div>)}
       </div>}
       {rows.map(([label,c])=>c&&<div key={label} className="line268">
         <b>{label} · {labels[c.status]}{c.sku?' · SKU '+c.sku:''}</b>
         {text(c.detail)}
         {source(c)}
       </div>)}
       <div className="foot268">Вклад не равен поступлениям. Сценарии не складываются с фактом. Ссылки на строки доступны в кабинете.</div>
      </div>
    })}
   </div>,document.body)}
 </>
}
