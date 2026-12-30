import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

type Row={
  status:'open'|'review'|'hold'|'closed';reason:string;action:string
  sku:string|null;order:string|null;ref:string;refs:string[];label:string
  amount:number|null;qty:number|null;missing:number|null;paid:number|null;outstanding:number|null
  charges:Partial<Record<'forward'|'reverse'|'other'|'credit',number|null>>
  fees:{net:number|null;reason:string};draft?:string;due?:string;firstCheck?:string
}
type Risk={sku:string;cases:number|null;units:number|null;blocked:boolean;top:string|null;count:number
  quality?:{signal:string;comparison:string;cards:Array<{supplier:string;batch:string;inspected:number;defects:number
    receipt:string;act:string;loss:number|null;point:number|null;claim?:number;contract?:string;effect?:number;expense?:number
    gross?:number;received?:number;eligible?:number;scenarioRef?:string
    choice?:{name:string|null;net:number|null;note:string};options?:Array<{name:string;saved:number;cost:number}>}>}
  follow?:{hints?:string[];sold?:number;gross?:number;expense?:number;cap?:number;net?:number;delta?:number;source?:string}
  total:number|null;known:number|null;net:number|null;action:string;after:number|null;turned:boolean
  bps:number|null;baseBps:number|null;alert:boolean;note:string;refs:string[];source?:string}
type Shop=PulseShop&{returns219?:{items:Row[];omitted:number;prevention?:Risk[];moreSku?:number}}
const pct=(bps:number)=>(bps/100).toFixed(2).replace('.',',')+'%'
const markets:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
const money=(v?:number|null)=>v==null?'нет данных':formatDriverMoney(BigInt(v))
const order={hold:0,open:1,review:2,closed:3}
const stage={open:'Не покрыто по себестоимости',hold:'Нужна сверка',review:'Поступление не подтверждено',closed:'По товару закрыто'}

export function Returns219({shops}:{shops:Shop[]}){
  const rows=shops.flatMap(s=>(s.returns219?.items??[]).map(row=>({
    row,shop:markets[s.market]+' · '+s.label,id:s.market+':'+s.id+':'+row.ref,
  }))).sort(({row:a},{row:b})=>order[a.status]-order[b.status]||
    (a.due||'9999').localeCompare(b.due||'9999')||(b.outstanding??0)-(a.outstanding??0))
  if(!rows.length)return null
  const omitted=shops.reduce((n,s)=>n+(s.returns219?.omitted??0),0)
  const risks=shops.flatMap(s=>(s.returns219?.prevention??[]).map(r=>({r,s})))
    .sort((a,b)=>(b.r.net??-1)-(a.r.net??-1))
  const hidden=shops.reduce((n,s)=>n+(s.returns219?.moreSku??0),0)
  return <>{risks.length>0&&<section data-prevent222 className={styles.contour+' mb-3 text-sm space-y-2 tabular-nums'}>
    <h2 className="text-xl font-semibold">Как снизить потери от возвратов</h2>
    {risks.map(({r,s})=><div key={s.market+':'+s.id+':'+r.sku} className="border-t pt-2">
      <b>{markets[s.market]} · {s.label} · SKU {r.sku}</b> · {r.blocked?'Нужна сверка':('Случаев: '+r.cases+(r.units==null?'':' · '+r.units+' шт.'))}
      {r.top&&<p>Причина из отчёта: {r.top} · случаев: {r.count}</p>}
      {!r.blocked&&<><p>{r.bps==null?'Для доли нужны связанные продажи за тот же период.':
        'Доля возвратов: '+pct(r.bps)+(r.baseBps==null?'':' · ранее '+pct(r.baseBps))+(r.alert?' · проверьте рост':'')}</p>
      <p>{r.total==null?('Полная стоимость не подтверждена.'+((r.known??0)>0?' Известно: '+money(r.known):'')):'Расходы на возвраты: '+money(r.total)}
      {r.after!=null&&(' · результат после возвратов: '+money(r.after)+(r.turned?' · товар стал убыточным':''))}</p>
      {r.net!=null&&<p>Если избежать возврата одной единицы: около {money(r.net)} на обратной доставке до затрат на изменения.</p>}</>}
      <p><b>{r.action}</b></p>
      {r.quality?<div data-quality224 className="space-y-1">
        <b>Качество поставок</b>
        {r.quality.cards.map(q=><div key={q.batch}>
          <p>{q.supplier} · партия {q.batch} · брак по акту: {q.defects} из {q.inspected} шт. ({(100*q.defects/q.inspected).toFixed(2).replace('.',',')}%)</p>
          <p>Потери после возмещений: {q.gross!=null&&<>{money(q.gross)} − {money(q.received)} = </>}{money(q.loss)} · оценка на 1 п. п. брака: {money(q.point)}</p>
          {q.claim!=null&&<p>По договору: {money(q.eligible)} · остаток для сверки с поставщиком: {money(q.claim)} · {q.contract}. Не прибавляйте к потерям.</p>}
          {q.effect!=null&&<p><b>{q.effect>=0?'Снижение':'Рост'} потерь при равном объёме: {money(Math.abs(q.effect))}</b> · учтены затраты {money(q.expense)}.</p>}
          {q.choice?.name&&<p><b>Сценарий следующей партии: {q.choice.name} · ожидаемый эффект {money(q.choice.net)}</b></p>}
          {q.choice&&!q.choice.name&&<p>{q.choice.note}</p>}
          {q.scenarioRef&&<p>Прогноз · {q.scenarioRef}</p>}
          {q.options?.map(o=><p key={o.name}>{o.name}: снижение потерь {money(o.saved)} − затраты {money(o.cost)} = {money(o.saved-o.cost)}</p>)}
          <p>{q.receipt} · {q.act}</p>
        </div>)}
        <p>{r.quality.comparison} {r.quality.signal}</p>
      </div>:<p>Для оценки качества нужны акт осмотра и связь партии с поставщиком.</p>}
      {r.follow?.sold!=null&&<p>Продажи по связанным строкам: {r.follow.sold} шт.</p>}
      {r.follow?.hints?.map(h=><p key={h}>{h}</p>)}
      {r.follow?.gross!=null&&<div data-effect223>
        <b>Что изменилось после проверки</b>
        <p>Экономия на обратной доставке при текущем объёме продаж: {money(r.follow.gross)} · затраты на меру: {money(r.follow.expense)} · остаток: {money(r.follow.net)}</p>
        {r.follow.cap!=null&&<p>Чтобы остаться в плюсе, затраты не должны превышать {money(r.follow.cap)}.</p>}
        <p>Изменение результата за период с учётом меры: {money(r.follow.delta)}. Сравнение не доказывает, что изменение вызвано именно этой мерой.</p>
        <p>{r.follow.source}</p>
      </div>}
      <p>{r.refs.join(' · ')} {r.source}</p>
    </div>)}
    {hidden>0&&<p>За пределами списка: {hidden} SKU.</p>}
  </section>}
  <section data-returns219 className={styles.contour+' mb-3 text-sm space-y-2 tabular-nums'}>
    <h2 className="text-xl font-semibold">Возвраты покупателей</h2>
    <p>Сумма возврата не равна потере. Отдельно проверяем товар, компенсацию продавцу и доставку.</p>
    {rows.map(({shop,row:r,id},i)=><details key={id} open={i===0} className="border-t pt-2">
      <summary>{shop}{r.sku?' · SKU '+r.sku:''}{r.order?' · заказ '+r.order:''} · <b>{stage[r.status]}{r.status==='open'?' '+money(r.outstanding):''}</b></summary>
      <div className="space-y-1 pt-1">
        <p>{r.label}{r.amount!=null?' · '+money(r.amount):''} · {r.ref}</p>
        <p>Возвращено: {r.qty==null?'количество неизвестно':r.qty+' шт.'} · не оприходовано: {r.missing==null?'нет данных':r.missing+' шт.'} · компенсация: {money(r.paid)}</p>
        <p>Доставка к покупателю: {money(r.charges.forward)} · обратно: {money(r.charges.reverse)} · прочие расходы: {money(r.charges.other)} · возмещение доставки: {money(r.charges.credit)}</p>
        <p>{r.fees.net==null?r.fees.reason:'Расходы на логистику после возмещения: '+money(r.fees.net)}</p>
        <p><b>{r.firstCheck||r.action}</b> {r.reason}</p>
        {!!r.refs.length&&<p>{r.refs.join(' · ')}</p>}
        {r.draft&&<div><b>Черновик для поддержки · не отправлен</b><p className="whitespace-pre-wrap">{r.draft}</p></div>}
      </div>
    </details>)}
    {!!omitted&&<p>Ещё строк за пределами списка: {omitted}.</p>}
  </section></>
}
