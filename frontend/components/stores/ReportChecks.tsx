
import {Clearance205,type StockItem} from './Clearance205'
const checks=[
  {id:'delivery',tab:1,title:'Дорогие доставки'},
  {id:'campaign',tab:4,title:'Бюджет рекламных кампаний'},
  {id:'funnel',tab:2,title:'Где теряются покупатели'}
] as const
type Check={status:'ok'|'hold';lines:string[];refs:string[];omitted:number;items?:StockItem[];profitLines?:string[];clearanceOrder?:string[]}
const signals=[
  {id:'agenda',tab:4,title:'Что проверить первым'},
  {id:'portfolio',tab:3,title:'ABC/XYZ и деньги в запасах'},
  {id:'native',tab:1,title:'Изменение расходов'},
  {id:'demand',tab:2,title:'Спрос по товарам'},
  {id:'turnover',tab:3,title:'Оборачиваемость и движение запасов'},
  {id:'shortage',tab:3,title:'Риск дефицита'},
  {id:'supply',tab:3,title:'Пополнение складов'},
  {id:'batches',tab:3,title:'Результат поставок'}
] as const
type Report={insights?:Partial<Record<typeof checks[number]['id'],Check>>;insightPeriods?:string[];
  signals?:Partial<Record<typeof signals[number]['id'],Check>>}

export function ReportChecks({shop:source,tab}:{shop:object;tab:number}){
  const shop=source as Report
  if(!shop.insights&&!shop.signals)return null
  const entries=[
    ...signals.map(item=>({...item,signal:true,report:shop.signals?.[item.id]})),
    ...checks.map(item=>({...item,signal:false,report:shop.insights?.[item.id]}))
  ]
  return <>{entries.map(({id,title,tab:target,signal,report})=>{
    if(!report||!(tab===target||tab===5||tab===0&&(signal?id==='agenda':report.status==='ok')))return null
    const waiting=report.status==='hold'
    return <section key={id} aria-label={title} data-check={signal?undefined:id} data-signal={signal?id:undefined} data-result={report.status}
       className="border-t py-2 text-sm space-y-1 break-words">
      {waiting?<details>
        <summary className="cursor-pointer">{title} · чего не хватает</summary>
        {report.lines.map((s,i)=><p key={i}>{s}</p>)}
      </details>:<h3 className="font-semibold">{title}</h3>}
      {shop.insightPeriods&&<p>Отдельная загрузка: {shop.insightPeriods.join(' и ')}. Не входит в сравнение выше.</p>}
      {!waiting&&report.lines.slice(0,id==='agenda'?1:undefined).map((s,i)=><p key={i}>{s}</p>)}
      {!waiting&&id==='agenda'&&report.lines.length>1&&<details>
        <summary className="cursor-pointer">Остальные проверки · {report.lines.length-1}</summary>
        {report.lines.slice(1).map((s,i)=><p key={i}>{s}</p>)}
      </details>}
      {report.omitted>0&&<p>Показаны первые {report.lines.length} строк, ещё {report.omitted}.</p>}
      {id==='portfolio'&&report.profitLines?.length?<div className="border-t py-2 space-y-1" data-profit-matrix>
        <h3 className="font-semibold">ABC/XYZ по прибыли</h3>
        {report.profitLines.map((s,i)=><p key={i}>{s}</p>)}
      </div>:null}
      {id==='portfolio'&&!waiting&&report.items&&<Clearance205 items={report.items} order={report.clearanceOrder}
        key={JSON.stringify([(source as {revision?:string}).revision,report.refs])}/>}
      {report.refs.length>0&&<details>
        <summary className="cursor-pointer">Источники расчёта · XLSX</summary>
        {report.refs.map((s,i)=><p key={i}>{s}</p>)}
      </details>}
    </section>
  })}</>
}
