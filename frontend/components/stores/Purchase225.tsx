import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

type Quote={supplier:string;price:number;qty:number;bad:number;good:number;freight:number;packing:number
  unit:number;cap:number|null;total:number;ref:string;discount:{unit:number|null;bps:number|null;total:number|null}}
type Plan={sku:string;source:string;unit:string;budget:number;target:number;demand:number;net:number;maxBps:number
  prices226?:Array<{supplier:string;article:string;minimum:number;price:number;prior:number;change:{delta:number;bps:number}
    qty:number;good?:number;extra?:number;impact?:{delta:number};download?:string;ref:string}>
  quotes:Quote[];history:{supplier:string;unit:number;batches:number}[]
  comparison:{winner:string|null;saving:number|null;note:string}
  allocation:{lots:Record<string,number>;cost:number|null;note:string;shortfall?:number}}
type Shop=PulseShop&{purchase225?:(Plan|{sku:string;hold:string})[]}
const money=(n:number|null)=>n==null?'нет данных':formatDriverMoney(BigInt(n))
const pct=(n:number|null)=>n==null?'—':(n/100).toFixed(2).replace('.',',')+'%'
const market:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}

function Purchase({p}:{p:Plan}){
  const {allocation:a,comparison:c}=p
  if(p.prices226)return <div data-prices226 className="space-y-2">
    <p>Потребность: {p.demand} {p.unit} · бюджет {money(p.budget)}</p>
    {a.cost==null?<b>{a.note}</b>:<>
      <b>Закупка с доставкой и упаковкой: {money(a.cost)} · остаток {money(p.budget-a.cost)}</b>
      <p>{a.note}</p>
    </>}
    {p.prices226.map((r,i)=><div key={r.supplier} className="border-t pt-2">
      <b>{r.supplier} · артикул {r.article} · {r.qty?'заказать '+r.qty+' '+p.unit:'в заказ не включён'}</b>
      <p>Цена: {money(r.prior)} → {money(r.price)} от {r.minimum} {p.unit} · изменение {money(r.change.delta)} ({pct(r.change.bps)})</p>
      {r.download&&r.impact&&<>
        <p>Товар: {money(r.qty*r.price)} · доставка и упаковка: {money(r.extra??null)} · ожидается годных {r.good} {p.unit}</p>
        <p>Влияние цены на прибыль при том же объёме: {money(r.impact.delta)}</p>
        <div className="flex py-2">
          <a className="decision-tool" download={'order-'+(i+1)+'.xlsx'} href={'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'+r.download}>Скачать проект заказа · {r.supplier}</a>
        </div>
      </>}
      <p>{r.ref}</p>
    </div>)}
    <p>Заказы не отправлены. В Excel указана стоимость товара без доставки и упаковки.</p>
  </div>
  return <div className="space-y-2">
    <p>Нужно {p.demand} {p.unit} · бюджет {money(p.budget)} · лимит одного поставщика {pct(p.maxBps)}</p>
    {a.cost==null?<b>{a.shortfall!=null?'До минимальной закупки не хватает '+money(a.shortfall)+'. План не составлен.':a.note}</b>:<>
      <b>План закупки: {money(a.cost)} · свободно {money(p.budget-a.cost)}</b>
      {p.quotes.filter(q=>Object.hasOwn(a.lots,q.supplier)).map(q=>{
        const n=a.lots[q.supplier]
        return <p key={q.supplier}>{q.supplier}: партий — {n}, заказать {n*q.qty} {p.unit} · ожидается годных {n*q.good} · {money(n*q.total)}</p>
      })}
    </>}
    <p>После расходов до закупки остаётся {money(p.net)} на годную единицу. Цель — сохранить {money(p.target)}.</p>
    {c.winner&&<p>По стоимости годной единицы лидирует {c.winner}. Разница со следующим предложением: {money(c.saving)}.</p>}
    {p.quotes.map(q=><div key={q.supplier} className="border-t pt-2">
      <b>{q.supplier} · цена {money(q.price)} → за годную единицу {money(q.unit)}</b>
      <p>Партия {q.qty} {p.unit} · ожидаемый брак {q.bad} · доставка {money(q.freight)} · упаковка {money(q.packing)}.</p>
      <p>{q.cap==null?'Цель недостижима даже при нулевой цене.':'Предел закупочной цены: '+money(q.cap)+'.'}
      {!!q.discount.unit&&<b> Запросите скидку {money(q.discount.unit)} ({pct(q.discount.bps)}) за единицу · {money(q.discount.total)} на партию.</b>}</p>
    </div>)}
    {p.history.length>0&&<p>По закрытым партиям, за годную единицу: {p.history.map(h=>h.supplier+' — '+money(h.unit)+' (партий: '+h.batches+')').join(' · ')}</p>}
    <p>{p.source} · {p.quotes.map(q=>q.ref).join(' · ')}</p>
  </div>
}

export function Purchase225({shops}:{shops:Shop[]}){
  return <>{shops.flatMap(s=>(s.purchase225??[]).map(p=>
    <section data-purchase225 key={s.market+':'+s.id+':'+p.sku} className={styles.contour+' mb-3 text-sm space-y-2 tabular-nums'}>
      <h2 className="text-xl font-semibold">У кого закупать · {market[s.market]} · {s.label} · SKU {p.sku}</h2>
      {'hold' in p?<p>{p.hold}</p>:<Purchase p={p}/>}
    </section>))}</>
}
