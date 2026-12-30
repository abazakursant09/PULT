import {formatDriverMoney,skuMoneyCents} from './money'
import type {SkuPromoPlanFact} from './types'

// Scenario money uses the established integer-kopeck tariff calculation:
// round the commission up, and round prices/quantities needed to break even up.
export type SkuPromoTerms={
  sku:string;campaign:string;period:string;nextStart:string;nextEnd:string;refs:string[];
  pastCost:string;price:string;cap:string;support:string;unitCost:string;otherPerBuyout:string;fixed:string;
  commissionBps:number;feeBase:'buyer'|'seller';retained:number;stock:number;
  alternative?:{price:string;retained:number;ref:string}
}

const zero=BigInt(0),one=BigInt(1),rates=BigInt(10000)
const ceilDiv=(a:bigint,b:bigint)=>(a+b-one)/b
const min=(a:bigint,b:bigint)=>a<b?a:b
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s
const hold=(reason:string)=>({kind:'hold' as const,reason})

export function promoUnitMargin(price:bigint,support:bigint,cost:bigint,other:bigint,rate:bigint,feeBase:'buyer'|'seller'){
  return price+support-ceilDiv((price+(feeBase==='seller'?support:zero))*rate,rates)-cost-other
}

export function nextPromoDecision(fact:SkuPromoPlanFact, terms:SkuPromoTerms|undefined) {
  const past=skuMoneyCents(fact.fact)
  if(fact.status!=='verified'||past===null||!fact.refs?.length||!fact.cutoff||!day(fact.cutoff))
    return hold('Нет связанного факта акции по этому SKU. Цену, порог и решение не рассчитываем.')
  if(!terms||terms.sku!==fact.sku||terms.campaign!==fact.campaign||terms.period!==fact.period||!terms.refs.some(ref=>ref.trim())||
      !day(terms.nextStart)||!day(terms.nextEnd)||terms.nextStart<=fact.cutoff||terms.nextStart>terms.nextEnd)
    return hold('Не подтверждены условия следующей акции именно для этого SKU и периода.')
  const [pastCost,price,cap,support,cost,other,fixed]=[
    terms.pastCost,terms.price,terms.cap,terms.support,terms.unitCost,terms.otherPerBuyout,terms.fixed,
  ].map(skuMoneyCents)
  if(pastCost===null||price===null||cap===null||support===null||cost===null||other===null||fixed===null||
      price<=zero||cap<price||[pastCost,support,cost,other,fixed].some(v=>v<zero)||
      !count(terms.commissionBps)||terms.commissionBps>=10000||!['buyer','seller'].includes(terms.feeBase)||
      !count(terms.retained)||!count(terms.stock))
    return hold('Нужны себестоимость, денежная поддержка, ставка с её базой, расходы, запас и консервативный объём. Неизвестное не заменяем нулём.')
  const rate=BigInt(terms.commissionBps)
  const feeSupport=terms.feeBase==='seller'?support:zero
  const unit=(p:bigint)=>promoUnitMargin(p,support,cost,other,rate,terms.feeBase)
  const target=(p:bigint)=>{
    const margin=unit(p)
    if(margin<zero||margin===zero&&fixed>zero)return null
    return fixed===zero?one:ceilDiv(fixed,margin)
  }
  const retained=min(BigInt(terms.retained),BigInt(terms.stock))
  const result=(p:bigint,n:bigint)=>unit(p)*n-fixed
  const pastNet=past-pastCost
  const now=result(price,retained)
  const atCap=target(cap)
  const atPrice=target(price)
  const floor=(q:bigint)=>{
    if(q===zero) return null
    const numerator=(cost+other+ceilDiv(fixed,q)-support)*rates+feeSupport*rate
    return numerator>zero?ceilDiv(numerator,rates-rate):one
  }
  const priceFloor=floor(retained)
  const fields={pastNet:formatDriverMoney(pastNet,true),currentPrice:formatDriverMoney(price),capPrice:formatDriverMoney(cap),
    currentResult:formatDriverMoney(now,true),priceFloor:priceFloor===null?null:formatDriverMoney(priceFloor),
    threshold:atPrice?.toString()??null,capThreshold:atCap?.toString()??null,retained:retained.toString(),
    stock:String(terms.stock),refs:Array.from(new Set([...fact.refs,...terms.refs]))}
  if(terms.stock===0||atCap===null||atCap>BigInt(terms.stock)) return {...fields,kind:'exclude' as const,
    reason:'Даже допустимый максимум цены и весь доступный запас не покрывают расходы. Не включайте SKU в эту акцию.'}
  if(now>zero&&pastNet>=zero) return {...fields,kind:'repeat' as const,
    reason:'Прошлая акция покрыла затраты, и текущая цена выдерживает подтверждённый осторожный объём.'}
  const alt=terms.alternative,altPrice=skuMoneyCents(alt?.price)
  if(now<=zero&&alt&&altPrice!==null&&altPrice>price&&altPrice<=cap&&alt.ref.trim()&&count(alt.retained)){
    const n=min(BigInt(alt.retained),BigInt(terms.stock)), out=result(altPrice,n)
    if(n>zero&&out>zero)return {...fields,kind:'reprice' as const,refs:Array.from(new Set([...fields.refs,alt.ref])),
      alternative:{price:formatDriverMoney(altPrice),threshold:target(altPrice)!.toString(),
        retained:n.toString(),result:formatDriverMoney(out,true)},
      reason:'Текущая цена не даёт положительного результата. Отдельно подтверждённый сценарий новой цены покрывает расходы.'}
  }
  return {...fields,kind:'hold' as const,reason:pastNet<zero&&now>zero?
    'Прошлая акция убыточна. Сначала подтвердите, чем отличаются новые условия; повтор не рекомендуем.':
    'Нет проверенного сценария с положительным результатом. Цена безубыточности не доказывает спрос по новой цене.'}
}
