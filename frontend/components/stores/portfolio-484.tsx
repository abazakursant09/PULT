import React,{useState} from 'react'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'

type Book={net:string;qty:string|null;parts:Record<string,string>;refs:Record<string,number[]>}
type Item={sku:string;mode:string;old:Book|null;new:Book|null;finding:{reason:string;check:string}|null;limit:{ceiling:string|null;stress:string|null;note:string}|null}
export type BookPair={items:Item[];audit:{assigned:string;general:string;total:string;count:number;unlinked:number}[]}
function Cost({item}:{item:Item}){
 const [value,setValue]=useState('')
 const current=item.new,limit=item.limit
 if(!limit)return null
 const qty=current?.qty
 const match=/^(\d{1,12})(?:[,.](\d{1,2}))?$/.exec(value)
 const cost=match?BigInt(match[1])*100n+BigInt((match[2]||'').padEnd(2,'0')):null
 const credit=BigInt(current?.parts['Пересчёт стоимости услуг']||0)
 const left=current&&qty&&cost!==null?BigInt(current.net)-BigInt(qty)*cost:null
 return <div id="margin484">
 <h4>Сколько остаётся на себестоимость</h4>
 {limit.ceiling!==null&&<div className="l-owner-values">
 <div>Продано, ед.<br/><b>{qty}</b></div>
 <div>Предел на единицу<br/><b>{rub(limit.ceiling)}</b></div>
 {credit>0n&&<div>Без положительного пересчёта<br/><b>{limit.stress===null?'Нет запаса':rub(limit.stress)}</b></div>}
 </div>}
 <p>До расходов без SKU и затрат вне отчёта. Учитываем все проданные единицы без восстановления себестоимости возвратов.</p>
 {qty?<div className="no-print"><div className="fields"><label>Ваша себестоимость единицы продажи, ₽<input inputMode="decimal" placeholder="По желанию · за весь комплект" value={value} onChange={e=>setValue(e.target.value)}/></label></div>
 {left!==null?<div aria-live="polite"><p>После себестоимости за второй период: <b>{rub(left,true)}</b>{credit>0n&&<> · без положительного пересчёта: <b>{rub(left-credit,true)}</b></>}</p>
 <p>{left<=0n?'Не увеличивайте партию до сверки начислений и затрат.':credit>0n&&left<=credit?'Без пересчёта запаса нет. Сначала подтвердите, повторится ли зачисление.':'Сравните запас с рекламой, налогами и остальными затратами до решения о поставке.'}</p></div>:value?<p role="alert">Введите неотрицательную сумму с точностью до копейки.</p>:null}</div>:null}
 <p className="l-dim">{limit.note}</p></div>
}
function Detail({item,dates}:{item:Item;dates:string[]}){
 const rows=[item.old,item.new]
 const labels=Array.from(new Set(rows.flatMap(r=>Object.keys(r?.parts||{}))))
 const at=(i:number,l:string)=>rows[i]?.parts[l]
 labels.sort((a,b)=>Number(BigInt(at(1,a)||0)-BigInt(at(1,b)||0))||a.localeCompare(b))
 return <div id="detail484">
 <div className="l-caps">{item.mode}　/　{dates.join(' → ')}</div>
 <h3 className="l-serif">{item.sku?'SKU '+item.sku:'Операции без SKU'}</h3>
 {item.finding?<><p>{item.finding.reason}</p><p><b>Первое действие. </b>{item.finding.check}</p></>:<p>Оставляем эти суммы на уровне магазина. Не прибавляйте их повторно.</p>}
 <div className="l-owner-values">{rows.map((r,i)=><div key={i}>{dates[i]}<br/><b>{r?rub(r.net):'нет строк'}</b></div>)}
 <div>Изменение<br/><b>{item.old&&item.new?rub(BigInt(item.new.net)-BigInt(item.old.net),true):'—'}</b></div></div>
 <Cost item={item}/>
 <h4>Из чего сложилась сумма · {labels.length} статей</h4>
 <p className="l-dim">Сначала самые крупные списания второго периода. Раскройте статью для проверки строк.</p>
 {labels.map(l=><details key={l}><summary>{l} · {rows.map((r,i)=>at(i,l)!==undefined?rub(r!.parts[l]):'нет строк').join(' → ')}</summary>
 {rows.map((r,i)=><p key={i}>{dates[i]} · {r?.refs[l]?.join(', ')||'нет строк'}</p>)}</details>)}
 </div>
}
export function Portfolio({book,dates}:{book:BookPair;dates:string[]}){
 const {items,audit}=book
 const [sku,setSku]=useState(items[0]?.sku)
 const item=items.find(r=>r.sku===sku)
 if(!item)return null
 const current=items.filter(r=>r.sku&&r.new)
 const negative=current.filter(r=>BigInt(r.new!.net)<0n)
 const missing=negative.filter(r=>!r.new!.qty)
 const groups=Array.from(new Set(items.map(r=>r.mode)))
 return <div id="portfolio" style={{paddingBlock:'24px'}}>
 <div id="balance484">
 <div className="l-caps">Ozon　/　{dates.join(' → ')}</div>
 <h3 className="l-serif">Баланс по товарам</h3>
 <p>Во втором периоде {current.length} SKU. Отрицательные начисления по итогу у {negative.length}, из них без подтверждённого количества продаж — {missing.length}. Это не чистая прибыль или убыток.</p>
 <div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'right',fontVariantNumeric:'tabular-nums'}}>
 <thead><tr>{['Период','По SKU','Без SKU','Всего'].map(s=><th key={s}>{s}</th>)}</tr></thead>
 <tbody>{audit.map((a,i)=><tr key={i}>{[dates[i],rub(a.assigned),rub(a.general),rub(a.total)].map((s,j)=><td key={j} style={{padding:'9px 5px',whiteSpace:'nowrap',borderTop:'1px solid var(--line)'}}>{s}</td>)}</tr>)}</tbody></table></div>
 <p>Без привязки к товару: {audit.map(a=>a.unlinked+' из '+a.count+' строк').join(' → ')}. Эти суммы уже вошли в итог магазина.</p>
 <div className="fields"><label>Выберите товар или расходы магазина<select value={sku} onChange={e=>setSku(e.target.value)}>
 {groups.map(g=><optgroup label={g} key={g}>{items.filter(r=>r.mode===g).map(r=><option key={r.sku} value={r.sku}>{r.sku||'Без SKU'} · {r.new?rub(r.new.net):'нет строк'}</option>)}</optgroup>)}</select></label></div>
 <details><summary>Очередь проверки · все товары</summary>
 <p>Сначала минусы с продажами, затем без подтверждённого количества. Положительные суммы сравниваем на единицу. Рост не означает, что закупка окупится.</p>
 {items.map(r=><div key={r.sku} className="l-owner-row"><div><button className="l-btn" onClick={()=>{setSku(r.sku);requestAnimationFrame(()=>document.getElementById('detail484')?.scrollIntoView())}}>{r.sku||'Без SKU'}</button> {r.mode}</div><div>{r.new?rub(r.new.net):'—'}</div></div>)}</details></div>
 <Detail key={sku} item={item} dates={dates}/>
 </div>
}
