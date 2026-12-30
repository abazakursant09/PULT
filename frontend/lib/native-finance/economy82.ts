import type {Row81} from './native81'
import {demand84} from './demand84'
import {price84} from './price84'
import {ads84,type Ad84} from './ads84'
import {buy84} from './buy84'
import {rank84,sort84} from './rank84'
import {plan85,read85,key85,type Group85} from './plan85'
import {roi85} from './roi85'
import {speed85} from './speed85'
import {turnover86} from './turnover86'
import {forecast87} from './forecast87'
import {read86} from './terms86'
import {track89} from './track89'
import {track94} from './track94'
import {track99} from './track99'
import {track104} from './track104'
import {track109} from './track109'
import {track114} from './track114'
import {track119} from './track119'
import {track124} from './track124'
import {track129} from './track129'
import {track134} from './track134'
import {track139} from './track139'
import {track144} from './track144'
import {follow148} from './follow148'
import {owner149} from './owner149'
import {owner159} from './owner159'
import {owner169} from './owner169'
import {owner179} from './owner179'
import {owner189} from './owner189'
import {owner199} from './owner199'
import {owner154,route154} from './owner154'
import {owner164} from './owner164'
import {owner174} from './owner174'
import {owner184} from './owner184'
import {owner194} from './owner194'
import {owner204} from './owner204'
import {pilot229} from './pilot229'
import {pilot239} from './pilot239'
import {pilot249} from './pilot249'
import {pilot259} from './pilot259'
import {pilot234} from './pilot234'
import {pilot244} from './pilot244'
import {pilot254} from './pilot254'
import {pilot264} from './pilot264'
import {parse85} from './budget85'
type Reverse83={returnFees83?:number|null;returnCount83?:number|null;ad84?:Ad84}
export type Econ82=Row81 & Reverse83 & {unit:number|null;extra:number|null;cogs:number|null;profit:number|null;commission:number|null;storage:number|null;other:number|null;reason:string}
import {price83} from './price83'
import {ads83} from './ads83'
import {buy83} from './buy83'
import {returns83} from './returns83'
import {range83} from './range83'
import type {PulseShop} from './types'
import type {Insight} from './types250'
import {profit82,compute82} from './profit82'
import {cost82} from './cost82'
import {bridge82} from './bridge82'
import {rank82} from './rank82'
import {price82} from './price82'
import {formatDriverMoney as rub} from './money'

type Raw=Row81 & Reverse83 & {commission?:number|null;storage?:number|null;other?:number|null;noReturn82?:boolean}
export type Shop82=PulseShop & {native81?:Raw[]}
type Disk=Pick<Storage,'getItem'|'setItem'>
type Costs=Record<string,[number,number]>
function key(s:Shop82){
  if(!s.costScope||!s.id||!s.market)throw Error('scope')
  return 'cost82:'+JSON.stringify([s.costScope,s.market,s.id])
}
const identity=(r:Raw)=>JSON.stringify([r.sku,r.period,r.barcode,r.pack])
function read(disk:Disk,s:Shop82):Costs{
  return JSON.parse(disk.getItem(key(s))||'{}')
}
export function save82(disk:Disk,s:Shop82,sku:string,period:string,price:[number,number]|null,all=false){
  const costs=read(disk,s)
  const selected=s.native81?.filter(r=>s.periods.includes(r.period)&&(all||r.sku===sku)&&(!period||r.period===period))
  if(!selected?.length)throw Error('empty')
  for(const r of selected){
    if(price)costs[identity(r)]=price
    else delete costs[identity(r)]
  }
  write389(disk,key(s),JSON.stringify(costs))
  return selected.length
}
import {gate339} from './gate339'
import {write389} from './history389'
export function economy82(shops:Shop82[],disk?:Disk){
  const groups:Group85[]=[]
  const sections=['Вклад по SKU','Стоимость продажи','Почему изменился вклад','Убыточные SKU','Пороги по товару','Итог ассортимента',
    'Цена и спрос','Лимит рекламы','Условия закупки','Цена возврата','Что делать с товаром',
    'Где заработать больше','Динамика спроса','Сравнить цены','Прирост от рекламы','Сколько закупить',
    'Общий лимит закупок','Состав закупки','Отложено и почему','Вклад на рубль','Срок продажи партии',
    'Повторный оборот','Календарь на 90 дней','Партии на 90 дней','Стресс оборота','Сравнить правила',
    'Прогноз на месяц','Состав затрат SKU','Точность прогноза','Отклонения SKU'].map(name=>({name,rows:[] as Insight[]}))
  for(const original of shops){
    const s=owner159(original)
    let costs:Costs={}
    if(disk)try{costs=read(disk,s)??{}}catch{}
    const rows=(s.native81??[]).filter(r=>s.periods.includes(r.period)).map((r):Econ82=>{
      const saved=costs[identity(r)]
      const valid=Array.isArray(saved)&&saved.length===2&&saved.every(Number.isSafeInteger)&&saved[0]>0&&saved[1]>=0
      const unit=valid?saved[0]:null
      const count=r.qty
      const ok=count!=null&&count>0&&valid&&saved.every(n=>Number.isSafeInteger(n*count))
      const reason=r.net==null?'Не сверены начисления по товару.':!count?'Нет подтверждённого количества продаж.':
        r.refunds!==0&&!r.noReturn82?'Нужна связь возвратов с исходными продажами и их себестоимостью.':
        !valid?'Укажите себестоимость и расходы вне отчёта за этот период.':!ok?'Сверьте количество и суммы.':''
      return compute82({...r,unit,cogs:ok?count*saved[0]:null,extra:ok?count*saved[1]:null,profit:null,
          commission:r.commission??null,storage:r.storage??null,other:r.other??null,reason})
    })
    const current=rows.filter(r=>r.period===s.periods[1])
    if(!current.length)continue
    const before=new Map(rows.filter(r=>r.period===s.periods[0]).map(r=>[r.sku,r]))
    const known=current.filter(r=>r.profit!=null)
    const sum=(group:Econ82[])=>group.reduce((v,r)=>v+BigInt(r.profit!),0n)
    const negative=known.filter(r=>r.profit!<0)
    const unique=new Set(current.map(r=>r.sku)).size===current.length
    const complete=unique&&known.length===current.length
    const comparable=complete&&before.size===rows.length-current.length&&before.size===current.length&&current.every(r=>{
      const old=before.get(r.sku)
      return old?.profit!=null&&old.barcode===r.barcode&&old.pack===r.pack
    })
    const total=sum(known)
    const past=comparable?sum([...before.values()]):null
    const rising=comparable?known.filter(r=>r.profit!>0&&before.get(r.sku)!.profit!<0).length:0
    const falling=comparable?negative.filter(r=>before.get(r.sku)!.profit!>0).length:0
    sections[5].rows.push({store:s.id,title:'Вклад ассортимента',status:complete?'fact':'hold',amount:complete?total:null,
      detail:s.periods[1]+' · Рассчитано '+known.length+' из '+current.length+' SKU.'+
        (complete?' В плюсе: '+known.filter(r=>r.profit!>0).length+'. В минусе: '+negative.length+' ('+rub(sum(negative))+').':' Общий итог не подтверждён.')+
        (past==null?' Нет полного сравнения.':'\nВклад: '+rub(past)+' → '+rub(total)+'. Изменение '+rub(total-past,true)+
        '. Из убытка в плюс: '+rising+'. Из плюса в убыток: '+falling+'.'),
      action:!unique?'Сверьте повторные строки SKU за один период.':!complete?
        (current.every(r=>r.qty==null)?'Нужны подтверждённые выкупы по SKU за период: количество и выручка. Платёж и отгрузка не подтверждают выкуп.':
        'Откройте «Вклад по SKU». '+(current.find(r=>r.reason)?.reason||'Сверьте данные товара.')):
        negative.length?'Откройте «Убыточные SKU» и проверьте самые крупные потери.':
        past!=null&&total<past?'Вклад снизился. Откройте «Почему изменился вклад» и сверьте расходы на товар.':'Убыточных товаров за период нет. Проверьте запас маржи.'})
    const calculators=[profit82,cost82,bridge82,rank82,price82]
    const ids=new Set(current.map(r=>r.sku))
    const history=rows.filter(r=>ids.has(r.sku))
    const duplicate=!unique||before.size!==rows.length-current.length
    groups.push({shop:s,current,before,duplicate})
    if(!duplicate){
      sections[19].rows.push(...roi85(history,s.id))
      sections[20].rows.push(...speed85(history,s.id))
    }
    const scenarios=[price83,ads83,buy83,returns83,range83,
      ()=>current.map(r=>rank84(r,before.get(r.sku),s.id)),demand84,price84,ads84,buy84]
    scenarios.forEach((fn,i)=>{
      const target=sections[6+i].rows
      if(!unique||before.size!==rows.length-current.length){
        target.push({store:s.id,title:'Повтор SKU',status:'hold',amount:null,
          detail:'Есть несколько итогов одного товара за период.',action:'Сверьте строки XLSX до выбора решения.'})
      }else target.push(...fn(history,s.id))
    })
    calculators.forEach((fn,i)=>{
      const cards=fn(i===2?rows:current,s.id)
      // Keep the loss subtotal in the explanation only: CSV sums individual SKUs.
      if(fn===rank82&&cards.length&&!cards[0].sku)cards[0]={...cards[0],amount:null}
      sections[i].rows.push(...cards)
    })
  }
  sort84(sections[11].rows)
  plan85(groups,read85(key85(shops),disk)).forEach((rows,i)=>sections[16+i].rows.push(...rows))
  turnover86(groups,read85(key85(shops),disk),read86(key85(shops),disk)).forEach((rows,i)=>sections[21+i].rows.push(...rows))
  forecast87(groups,disk).forEach((rows,i)=>sections[26+i].rows.push(...rows))
  const key=key85(shops),budget=read85(key,disk),terms=read86(key,disk)
  const first=[track89,track94,track99,track104,track109,track114].map(fn=>fn(groups,budget,terms))
  const names=['Цена и акция','Реклама по SKU','План пополнения','Доставка и возвраты','Деньги и резервы','Роль товара']
  first.forEach((rows,i)=>sections.push({name:names[i],rows}))
  let goal:bigint|null=null
  try{if(key)goal=parse85(disk?.getItem('goal148:'+key)??'')}catch{}
  const second=[track119,track124,track129,track134].map(fn=>fn(groups,budget,terms,first))
  second.push(track139(groups,budget,terms,first,goal),track144(groups,budget,terms,first))
  const labels=['Стратегия цены','Рекламные вложения','Очередность закупок','Проверка удержаний','План капитала','Решения собственника']
  const results=follow148(groups,[...first,...second],disk)
  second[5]=results.concat(second[5])
  second.forEach((rows,i)=>sections.push({name:labels[i],rows}))
  const source=sections.map(section=>section.rows)
  const titles=['Итоги по товарам','Что проверить первым','История действий','Сверка затрат','Комплект магазина']
  const functions=[owner149,owner169,owner179,owner189,owner199]
  functions.forEach((fn,i)=>sections.push({name:titles[i],rows:groups.flatMap(g=>fn(g,source,disk))}))
  const primary=sections.map(s=>s.rows)
  const checks=['Ближайшее действие','Что найдено в XLSX','Проверка экономии','Результат действия','Надёжность прогноза','Следующий отчёт']
  ;[owner154,owner164,owner174,owner184,owner194,owner204].forEach((fn,i)=>{
    sections.push({name:checks[i],rows:groups.flatMap(g=>{
      const rows=fn(g,primary,disk)
      if(i!==0)return rows
      const route=89+route154(g,primary)
      return rows.map(r=>({...r,route208:route===131&&r.sku?89:route}))
    })})
  })
  const full=sections.map(s=>s.rows)
  const pilot=['Цена решения','Прибыль магазина','Спорные расходы','С чего начать продавцу']
  ;[pilot229,pilot239,pilot249,pilot259].forEach((fn,i)=>{
    sections.push({name:pilot[i],rows:groups.flatMap(g=>fn(g,full,disk))})
  })
  const final=sections.map(s=>s.rows)
  const more=['Изменение расходов','Порог прибыли','Черновик в поддержку','Итог для собственника']
  ;[pilot234,pilot244,pilot254,pilot264].forEach((fn,i)=>{
    sections.push({name:more[i],rows:groups.flatMap(g=>fn(g,final,disk))})
  })
  for(const group of groups){
    const verdict=gate339(group)
    if(verdict.status!=='hold')continue
    const store=group.shop.id
    const partialWB=group.shop.market==='wildberries'&&!!group.shop.partial
    const missingUnits=group.shop.market==='yandex'&&group.current.every(r=>r.qty==null)&&!!group.shop.partial
    const explicit=verdict.delta!=null
    if(!explicit&&!verdict.blocking&&!group.current.every(r=>r.profit!=null))continue
    sections.forEach(({rows},i)=>{
      if(i===0&&!explicit){
        if(verdict.blocking)for(const row of rows)if(row.store===store){
          row.status='hold'
          row.title='Нужна сверка начислений'
          row.amount=null
          row.detail=group.shop.periods[1]+' · '+verdict.reason
          row.action=verdict.reason
        }
        return
      }
      const shared=i>=16&&i<=25||i===34||i===40
      let replaced=false
      for(let j=rows.length-1;j>=0;j--){
        const r=rows[j]
        if(r.store!==store&&!shared)continue
        if(replaced){rows.splice(j,1);continue}
        replaced=true
        rows[j]={store:r.store,sku:r.store===store?verdict.sku:undefined,
          title:missingUnits?'Нет подтверждённых продаж в штуках':'Нужна сверка начислений',amount:null,status:'hold',
          detail:group.shop.periods[1]+' · '+verdict.reason,
          action:missingUnits?'Сверьте количество выкупов по заказу и SKU. Платежи и отгрузки не подтверждают выкуп.':
            partialWB?'Сверьте сводку и детализацию WB по номеру отчёта и датам. Добавьте недостающие строки за период.':
            (verdict.sku?'SKU '+verdict.sku+': ':'')+verdict.reason}
      }
    })
  }
  return sections
}
