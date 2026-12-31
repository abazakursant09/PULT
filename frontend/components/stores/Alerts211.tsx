import {formatDriverMoney} from '@/lib/native-finance/money'
import {queue} from '@/lib/native-finance/queue212'
import {Record214,type Receipt} from './Record214'

type Option={kind:'fast'|'move';donor?:string;label:string;fee:number;net:number;rawNet?:number;qty:number;eta:string;snapshot?:Receipt;trust?:{level:string;reason:string}}
export type Risk={reason:string}|{first:string|null;eta:string;units:number;stock:number;span:number;delay:number|null;loss:number|null;gain:number|null;choices?:Option[]}
type Row={id:string;name:string;risk?:Risk;scope?:string}
type Plan={orders:Record<string,number>;spent:number;gain:number;chosen:string[]}
const rub=(value:number)=>formatDriverMoney(BigInt(value))
const date=(d:string)=>d.split('-').reverse().join('.')
const title=(q:Option)=>q.kind==='fast'?'Ускорить поставку':'Переместить со склада '+q.label

export function offers212(rows:Row[]){
  return rows.flatMap(r=>r.risk&&'choices' in r.risk?(r.risk.choices??[]).map((q,i)=>({
    ...q,id:JSON.stringify([r.id,i]),target:r.id,name:r.name
  })):[])
}
export function Alerts211({rows,plan,budget,buys}:{rows:Row[];plan:Plan|null;budget:number;buys:{id:string;gain:number;cost:number}[]}){
  const list=rows.filter(r=>r.risk)
  if(!list.length)return null
  const offers=offers212(rows)
  const actions=queue([
    ...offers.filter(q=>plan?.chosen.includes(q.id)).map(q=>({id:q.id,net:q.net,text:title(q)+' · '+q.name+' · '+q.qty+' шт. к '+date(q.eta)+' · расходы '+rub(q.fee)})),
    ...buys.flatMap(b=>{
      const qty=plan?.orders[b.id]??0
      return qty?[{id:b.id,net:qty*b.gain,text:'Закупить · '+rows.find(r=>r.id===b.id)?.name+' · '+qty+' шт. на '+rub(qty*b.cost)}]:[]
    })
  ])
  return <section data-shortage211 className="border-t py-3 space-y-3">
    <h3 className="text-xl font-semibold">Что сделать в первую очередь</h3>
    {actions.map((a,i)=><div className="flex flex-wrap justify-between font-semibold" key={a.id}>{i+1}. {a.text}<span>+{rub(a.net)}</span></div>)}
    {plan&&<p>Общие расходы {rub(plan.spent)} · останется {rub(budget-plan.spent)} · прогноз эффекта {rub(plan.gain)}</p>}
    <p>До утра поступления при прежнем темпе продаж. Прогноз сравниваем с ожиданием, не с фактическим убытком.</p>
    {list.map(({id,name,risk,scope})=>{
      if(!risk||'reason' in risk)return <p key={id}>{name} · {risk?.reason}</p>
      const variants=offers.filter(o=>o.target===id)
      const chosen=variants.find(o=>plan?.chosen.includes(o.id))
      const batch=variants[0]?.snapshot?.batch
      const key=JSON.stringify(['plan214',scope,id,batch])
      return <div key={id} className="border-t pt-2 space-y-1">
        <b>{name} · {risk.units?'может не хватить '+risk.units+' шт.':'запаса хватит'}</b>
        <p>Свободно {risk.stock} шт. · поступление {date(risk.eta)}{risk.delay===null?'':risk.delay?' · задержка '+risk.delay+' дн.':' · в срок'}</p>
        {risk.first&&<p>С {date(risk.first)} · {risk.span} дн. дефицита. {risk.loss===null?'Для суммы подтвердите прибыль на единицу.':
          risk.loss>0?'Под риском '+rub(risk.loss)+' прибыли ('+risk.units+' × '+rub(risk.gain!)+').':'Положительной прибыли под риском нет.'}</p>}
        {risk.units>0&&risk.loss!==null&&!chosen&&<p>{!variants.length?'Нет подтверждённого выгодного варианта. Проверьте стоимость и сроки.':!plan?'Для выбора проверьте бюджет и условия.':'Ожидать · без доплаты. Бюджет или доступный запас ограничивает выбор.'}</p>}
        {variants.map(q=><p key={q.id}>{q===chosen?'Выбрано: ':''}{title(q)} · {q.qty} шт. · доплата {rub(q.fee)} · эффект +{rub(q.net)}{q.rawNet!=null&&q.rawNet!==q.net?' (до поправки по истории: '+rub(q.rawNet)+')':''}{plan&&q!==chosen?
          (q.fee>budget?' · дороже бюджета':chosen&&chosen.net>q.net?' · меньше выгода на '+rub(chosen.net-q.net):' · не входит в общий план'):''}</p>)}
        {variants.filter(q=>q.trust?.level==='low').map(q=><p key={'warn'+q.id}>{title(q)}: низкая точность. {q.trust?.reason}.</p>)}
        {scope&&batch&&<Record214 key={key} storageKey={key} offer={chosen}/>}
      </div>
    })}
  </section>
}
