import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {Home,Truck,TrendingUp,Boxes,ListChecks,Receipt,Layers,Calculator} from 'lucide-react'
import {useCloseRail} from '@/components/seller/Shell'
import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import {queue} from '@/lib/native-finance/director'
import type {compute} from './OwnerProfit'
import styles from '@/components/dashboard/cabinet.module.css'

export const titles=['Итоги магазина','Логистика и расходы','Что изменили товары','Ассортимент','План действий','Сверка начислений','Группы и каталог','Себестоимость']
const icons=[Home,Truck,TrendingUp,Boxes,ListChecks,Receipt,Layers,Calculator]
export function DecisionMenu({tab,go}:{tab:number;go:(n:number)=>void}){
  const [rail,target]=useState<HTMLElement|null>(null)
  const close=useCloseRail()
  useEffect(()=>target(document.getElementById('decision-navigation')),[])
  const menu=<nav aria-label="Центр решений">{titles.map((title,i)=>{
    const Icon=icons[i]
    return <button key={title} className={'s-nav'+(tab===i?' on':'')} aria-current={tab===i?'page':undefined}
      onClick={()=>{go(i);close()}}><Icon size={18}/>{title}</button>
  })}</nav>
  return rail?createPortal(menu,rail):menu
}
type Row=ReturnType<typeof compute>
export function DecisionSection({rows,tab,go,shop}:{rows:Row[];tab:number;go:(n:number)=>void;shop:PulseShop}){
  if(!rows.length)return (tab===0&&!shop.lines.length)||(tab===7&&!shop.profitBasis?.length)
    ?<button className="decision-tool" onClick={()=>go(5)}>Проверить комплект отчётов</button>:null
  const ready=rows.every(r=>r.ready)
  const sum=(i:0|1,key:'delivery'|'ads'|'fee'|'other'|'sales'|'refunds')=>rows.reduce((s,r)=>s+BigInt(r.item.pair[i][key]),BigInt(0))
  const total=(i:0|1)=>rows.reduce((s,r)=>s+(i?r.after:r.before),BigInt(0))
  const net=rows.some(r=>r.item.net)
  const list=ready?queue(rows).entries:[]
  const link=(n:number,label:string)=><button className="decision-tool" onClick={()=>go(n)}>{label} →</button>
  const table=(headers:string[],lines:string[][])=><div style={{overflowX:'auto'}}><table className="decision-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{lines.map((l,i)=><tr key={i}>{l.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
  if(tab===0)return <>
    <h2 className="text-xl font-semibold mt-3">{ready?'Вклад после себестоимости':'Продажи по строкам отчёта'} · {rub(ready?total(1):sum(1,'sales'))} <span className={styles.caption}>{rub(ready?total(1)-total(0):sum(1,'sales')-sum(0,'sales'),true)} к прошлому периоду</span></h2>
    <p className={styles.caption}>До налогов и общих расходов. {rows.some(r=>r.item.direct)?'Полнота начислений не подтверждена.':''}</p>
    <div className="mt-3">{!ready?link(7,'Уточнить себестоимость'):list.length?link(4,list[0].row.item.sku+' · '+(list[0].report.best?.title??'Проверить убыток')):link(2,'Посмотреть вклад товаров')}</div></>
  if(tab===1||tab===5){
    const labels={sales:'Продажи',refunds:'Возвраты',delivery:'Логистика',fee:'Комиссия',ads:'Реклама',other:'Прочие расходы'}
    const keys=(Object.keys(labels) as Array<keyof typeof labels>).filter(k=>!(net&&k==='fee')&&(tab===5||!['sales','refunds'].includes(k)))
    return <>{table(['По связанным SKU','Ранее','Сейчас','Разница'],keys.map(k=>[labels[k],rub(sum(0,k)),rub(sum(1,k)),rub(sum(1,k)-sum(0,k),true)]))}
      {net&&<p>Комиссия уже учтена в продажах.</p>}
      {!!shop.lines.length&&<p className={styles.caption}>В таблице — только операции с привязкой к товарам. Ниже — данные отчёта магазина. Эти суммы нельзя складывать.</p>}</>
  }
  if(tab===2)return <>{table(['Товар','Выкупы, шт.','Вклад ранее','Вклад сейчас','Изменение'],rows.map(r=>[r.item.sku,String(r.item.pair[1].qty),...(!r.ready?['—','—','—']:[rub(r.before),rub(r.after),rub(r.after-r.before,true)])]))}
    {link(7,ready?'Проверить расчёт вклада':'Указать себестоимость')}</>
  if(tab===4)return !ready?link(7,'Заполнить себестоимость'):!list.length?<p>Нет приоритетных действий по вкладу товаров.</p>:<>
    {list.map(({row,report},i)=><div key={i} className="py-2 border-t"><b>{i+1}. {row.item.sku} · {rub(row.after)}</b>
    <p>{report.stop?'Приостановите повторную закупку. ':''}{report.best?report.best.title+' · ориентир '+rub(report.best.gain,true):report.driver?'Проверьте изменение: '+report.driver[0]+' · '+rub(report.driver[1],true):'Проверьте цену безубыточности.'}</p></div>)}
    {link(7,'Открыть себестоимость для проверки расчёта и сохранения решения')}</>
  if(tab===6)return <>
    {rows.some(r=>!r.item.assortment?.supplierSku)&&<p>Для товаров без связи проверьте код поставщика и единицу товара. Одного названия недостаточно.</p>}
    {table(['Товар','Единица','Код поставщика','Доступно'],rows.map(({item:v})=>[v.sku,v.unit,v.assortment?.supplierSku??'Нет связи',v.assortment?String(v.assortment.stock-v.assortment.reserved):'Нет остатка']))}
  </>
  return null
}
