import {useState} from 'react'
import {formatDriverMoney} from '@/lib/native-finance/money'

type Result={state:'hold';reason:string}|{state:'open'|'closed';value:number|null;missing:number;paid:number;restored:number;potential:number|null;outstanding:number|null;draft:string|null;sources:string[]}
export type Receipt216={sku:string;batch:string;qty:number;received?:number;packed?:number;delta?:number;late?:boolean;refs?:string[];status:string;recovery217?:Result}
const money=(n:number)=>formatDriverMoney(BigInt(n))
const states:Record<string,string>={complete:'Принято полностью',short:'Принято меньше плана',over:'Принято больше плана',partial:'Приёмка продолжается',conflict:'Документы расходятся',missing:'Нет подтверждения приёмки'}

function Recovery({caseData:c}:{caseData:Result}){
  const [notice,setNotice]=useState('')
  if(c.state==='hold')return <p role="status">{c.reason}</p>
  const message=c.draft
  return <div data-recovery217 className="space-y-1 py-2">
    <b>{c.state==='closed'?'Стоимость недостачи покрыта':c.outstanding==null?'Уточните себестоимость партии':'Не покрыто по себестоимости: '+money(c.outstanding)}</b>
    <p>Недостача: {c.missing} шт.{c.value!=null?' на '+money(c.value):''} · вернули товаром {c.restored} шт. · компенсации за вычетом сторно {money(c.paid)}</p>
    {!!c.sources.length&&<p>{c.sources.join(' · ')}</p>}
    {c.state==='open'&&<p>Это оценка затрат продавца, не сумма к выплате.{c.potential!=null?' Возможная упущенная прибыль: '+money(c.potential)+'. В расчёт недостачи не входит.':''}</p>}
    {message&&<details><summary>Проверить черновик обращения</summary>
      <p data-draft217 className="whitespace-pre-line py-2">{message}</p>
      <button type="button" className="border rounded-md px-3 py-1" onClick={async()=>{
        try{await navigator.clipboard.writeText(message);setNotice('Скопировано. Ничего не отправлено.')}
        catch{setNotice('Выделите текст и скопируйте вручную.')}
      }}>Скопировать черновик</button> <span role="status">{notice}</span>
    </details>}
  </div>
}

type LocalWindow=Window&{intake217?:(scope:string,sku:string,batch:string,files:string[])=>Promise<Receipt216>}
export function ReceiptCard({original,market,scope}:{original:Receipt216;market:string;scope?:string}){
  const [r,set]=useState(original)
  const [busy,setBusy]=useState(false)
  const load=typeof window!=='undefined'&&(window as LocalWindow).intake217
  async function submit(files:File[]){
    if(!scope||!load||busy||!files.length)return
    setBusy(true)
    try{
      const payload=await Promise.all(files.map(async file=>{
        const data=new Uint8Array(await file.arrayBuffer())
        let text=''
        for(let i=0;i<data.length;i+=8192)text+=String.fromCharCode(...data.subarray(i,i+8192))
        return btoa(text)
      }))
      set(await load(scope,r.sku,r.batch,payload))
    }catch{set({sku:r.sku,batch:r.batch,qty:r.qty,status:'conflict'})}
    finally{setBusy(false)}
  }
  return <div data-receipt216 className="border-t pt-2">
    {!busy?<><p><b>SKU {r.sku} · партия {r.batch} · {states[r.status]}</b></p>
      <p>План {r.qty} шт.{r.packed!=null?' · в упаковке '+r.packed+' шт.':''}
        {r.received!=null?' · принято '+r.received+' шт.':''}{r.delta!=null?' · к плану '+r.delta+' шт.':''}
        {r.late?' · после срока':''}</p>
      {r.status==='conflict'&&<p>Проверьте магазин, номер поставки и версию документа.</p>}
      {r.status==='missing'&&<p>{market==='ozon'?'Нужен акт фактической приёмки Ozon, не доверительный отчёт.':market==='yandex'?'Сверьте акт вторичной приёмки Маркета.':'Нужен отчёт сверки WB по этой поставке.'}</p>}
      <p>{r.refs?.join(' · ')}</p>
      {r.recovery217&&<Recovery key={JSON.stringify(r.recovery217)} caseData={r.recovery217}/>}
    </>:<p>Сверяем документы…</p>}
    {scope&&load&&<label>Сверить документы поставки <input type="file" accept=".xlsx" multiple disabled={busy}
      onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void submit(files)}}/></label>}
  </div>
}
