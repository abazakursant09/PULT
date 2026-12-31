import React,{useState} from 'react'
import {formatDriverMoney as rub,skuUnitPrice} from '@/lib/native-finance/money'
import type {BookPair} from './portfolio-484'

type Props={book:BookPair;dates:string[];ads:{spend:string|null;before:string|null};leaders:{leader:string;exposure:string|null};adjustment:string}
function amount(s:string){
 return skuUnitPrice(s.trim().replace(/[ \u00a0\u202f]/g,''))
}
function jump(id:string){document.getElementById(id)?.scrollIntoView()}
export function Owner508({book,dates,ads,leaders,adjustment}:Props){
 const [values,set]=useState(['','','','',''])
 const [cost,other,tax,goal,unit]=values.map(amount)
 const [first,second]=book.audit
 const total=BigInt(second.total)
 const credit=BigInt(adjustment)>0n?BigInt(adjustment):0n
 const spend=ads.spend===null?null:BigInt(ads.spend)
 const previous=ads.before===null?null:BigInt(ads.before)
 const net=cost===null||other===null||tax===null?null:total-cost-other-tax
 const room=net===null||goal===null?null:net-goal
 const ceiling=room===null||spend===null||spend<0n?null:room+spend
 const loss=book.items.filter(r=>r.sku&&r.new&&BigInt(r.new.net)<0n)
 const sumLoss=loss.reduce((s,r)=>s-BigInt(r.new!.net),0n)
 const field=(i:number,label:string)=><label>{label}<input inputMode="decimal" value={values[i]} placeholder="₽" onChange={e=>set(values.map((v,j)=>j===i?e.target.value:v))}/>
 {values[i]&&amount(values[i])===null&&<span role="alert">Введите сумму от 0, до двух знаков после запятой.</span>}</label>
 const task=(link:string,title:string,text:string,v:string)=><div className="l-owner-row">
 <div><button className="l-btn" type="button" onClick={()=>jump(link)}>{title}</button><p>{text}</p></div><div><b>{v}</b></div></div>
 return <div id="owner508" style={{paddingBlock:'24px'}}>
 <div id="queue508">
 <div className="l-caps">Магазин　/　{dates.join(' → ')}</div>
 <h3 className="l-serif">Что осталось после начислений Ozon</h3>
 <div className="l-owner-values">
 <div>По товарам<br/><b>{rub(second.assigned)}</b></div>
 <div>Без привязки к SKU<br/><b>{rub(second.general,true)}</b></div>
 <div>Итого за второй период<br/><b>{rub(total)}</b></div></div>
 <p>Изменение к первому периоду: <b>{rub(total-BigInt(first.total),true)}</b>. Это не выплата и не чистая прибыль.</p>
 {credit>0n&&<p>Если положительный пересчёт услуг не повторится, при остальных равных останется <b>{rub(total-credit)}</b>.</p>}
 <h4>Что проверить до следующей закупки</h4>
 {loss.length>0&&task('portfolio','Разобрать отрицательные суммы',loss.length+' SKU с отрицательным сальдо. Начните с '+loss[0].sku+': сверьте списания с датами продаж. Не считайте весь минус устранимым.',rub(-sumLoss))}
 {spend!==null&&spend>0n&&task('ads508','Сверить продвижение', (previous!==null?'Изменение расходов: '+rub(spend-previous,true)+'. ':'')+'Проверьте связанные выкупы и возвраты кампаний перед изменением бюджета.',rub(spend))}
 {leaders.exposure&&task('leaders508','Проверить запас лидеров','Сумма до трёх ведущих SKU с положительным сальдо. Начните с '+leaders.leader+': сверьте остаток и сроки пополнения. Это не прогноз потерь.',rub(leaders.exposure))}
 <p className="l-dim">Суммы относятся к разным срезам одного отчёта. Не складывайте их.</p>
 <nav>{[['budget508','Рассчитать результат'],['general508','Все статьи без SKU'],['leaders508','Ведущие товары']].map(([id,t])=><button key={id} type="button" className="l-btn" onClick={()=>jump(id)}>{t}</button>)}</nav></div>
 <div id="budget508" className="no-print" style={{paddingBlock:'24px'}}>
 <div className="l-caps">Мой сценарий　/　{dates[1]}</div>
 <h3 className="l-serif">Сколько останется после моих затрат</h3>
 <p>Начислено {rub(total)}. Укажите только затраты вне отчёта. Реклама Ozon, комиссии и доставка уже учтены. Себестоимость — за весь магазин с учётом возвратов, независимо от пробных расчётов по SKU.</p>
 <div className="fields">{field(0,'Себестоимость, ₽')}{field(1,'Прочие расходы, ₽')}{field(2,'Налоги, ₽')}</div>
 {net===null?<p>Для итога заполните все три поля. Если затрат нет, укажите 0. Данные не сохраняются.</p>:
 <div className="l-owner-values" aria-live="polite">
 <div>После введённых затрат<br/><b>{rub(net,true)}</b></div>
 {credit>0n&&<div>Без пересчёта услуг<br/><b>{rub(net-credit,true)}</b></div>}
 </div>}
 <div className="fields">{field(3,'Желаемый результат за период, ₽')}</div>
 {room===null?<p>Укажите цель для расчёта запаса. Для безубыточности введите 0.</p>:<>
 <p>{room<0n?'До цели не хватает: ':'Сверх цели: '}<b>{rub(room<0n?-room:room)}</b>.</p>
 {ceiling!==null&&<p>{ceiling<0n?'Даже без затрат на продвижение цель не достигается.':'Предельные расходы на продвижение при тех же продажах и остальных затратах: '+rub(ceiling)+'.'} Это не рекомендация изменить бюджет: объём продаж может измениться.</p>}
 {credit>0n&&room>=0n&&room<credit&&<p>Без положительного пересчёта цель не достигается. Не закладывайте его в следующий период без подтверждения.</p>}
 </>}
 {spend!==null&&spend>0n&&<>
 <h4>Сколько дополнительных выкупов покроют продвижение</h4>
 <div className="fields">{field(4,'Вклад одного дополнительного выкупа после переменных затрат, до рекламы, ₽')}</div>
 {unit===null?<p>Нужен вклад от дополнительной продажи, а не цена товара.</p>:unit===0n?<p>При нулевом вкладе выкупы не покроют рекламу.</p>:<p>Для покрытия {rub(spend)} нужно минимум <b>{((spend+unit-1n)/unit).toLocaleString('ru-RU')} дополнительных выкупов</b>. Это расчётный порог, не доказательство окупаемости кампаний.</p>}
 </>}
 <button type="button" className="l-btn" onClick={()=>set(['','','','',''])}>Сбросить сценарий</button>
 </div></div>
}
