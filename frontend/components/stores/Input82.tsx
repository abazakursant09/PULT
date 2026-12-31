import {useState} from 'react'
import {save82,type Shop82} from '@/lib/native-finance/economy82'
import {read66} from '@/lib/native-finance/cost66'

function cents(s:string){
  if(!/^\d{1,8}([.,]\d{1,2})?$/.test(s.trim()))return NaN
  const [a,b='']=s.trim().split(/[.,]/)
  return Number(a)*100+Number(b.padEnd(2,'0'))
}
export function Input82({shop,sku}:{shop:Shop82;sku:string}){
  const [unit,setUnit]=useState(''),[extra,setExtra]=useState('')
  const [all,setAll]=useState(false),[period,setPeriod]=useState(shop.periods[1])
  const [note,tell]=useState('')
  const n=new Set(shop.native81?.filter(r=>shop.periods.includes(r.period)&&(!period||r.period===period)).map(r=>r.sku)).size
  function save(clear:boolean){
    const u=cents(unit),e=cents(extra)
    if(!clear&&(!(u>0)||!(e>=0))){tell('Укажите цену больше нуля и расходы. Если расходов нет, введите 0.');return}
    try{
      const count=save82(window.localStorage,shop,sku,period,clear?null:[u,e],all)
      tell((clear?'Удалено':'Сохранено')+' строк: '+count)
      window.dispatchEvent(new Event('history241'))
    }catch{tell('Не удалось сохранить. Проверьте магазин и настройки браузера.')}
  }
  return <details data-input82 className="mt-3 space-y-2">
    <summary>Уточнить расходы на единицу</summary>
    <p className="s61hint">Необязательно. Укажите цену за продаваемую единицу или комплект, чтобы увидеть вклад товара. Не повторяйте расходы из XLSX.</p>
    <label>Себестоимость, ₽ <input className="decision-tool w-28" aria-label="Себестоимость SKU" inputMode="decimal" value={unit} onChange={e=>setUnit(e.target.value)}/></label>
    <button className="underline" type="button" onClick={()=>{
      const v=read66(window.localStorage,shop,sku)
      if(v)setUnit((Number(v)/100).toFixed(2));else tell('Нет сохранённой цены этого SKU.')
    }}>Взять цену из расчёта товара</button>
    <div><label>Доп. расходы, ₽ <input className="decision-tool w-28" aria-label="Расходы вне XLSX" placeholder="0, если нет" inputMode="decimal" value={extra} onChange={e=>setExtra(e.target.value)}/></label></div>
    <select className="decision-tool" aria-label="Период цены" value={period} onChange={e=>setPeriod(e.target.value)}>
      {shop.periods.map(p=><option key={p} value={p}>{p}</option>)}<option value="">Оба периода</option>
    </select>
    <div><label><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Одинаковые расходы для всех {n} SKU этого магазина</label></div>
    <button className="decision-tool" type="button" onClick={()=>save(false)}>{all?'Заменить расходы для всех':'Применить к SKU '+sku}</button>
    {!all&&<button className="underline" type="button" onClick={()=>save(true)}>Сбросить для SKU</button>}
    <p role="status">{note}</p>
  </details>
}
