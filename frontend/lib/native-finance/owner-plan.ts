import type {NativeFinancePreview} from './types'
import {formatDriverMoney as money} from './money'

type Item = {
  market:'wb'|'ozon'|'ym';sku:string;localSku:string;group:string;source:string
  available:number;inbound:number;history:number[];expected:number;errors:number[]
  worstError:number;lastError:number;need:number;pack:number;minimum:number
  qty:number;spend:string;effect:string;reason:string
}
export type OwnerPlan = {hold:string}|{
  asOf:string;rows:Item[];budget:string;reserve:string;free:string;effect:string;remaining:Record<string,number>
}
const names={wb:'WB',ozon:'Ozon',ym:'ЯМ'}
const hold=(action:string)=>[{key:'owner-hold',title:'Поставка пока не рассчитана',
  note:'Финансовый отчёт не подтверждает складской остаток.',period:null,action,lines:[]}]
const missing='Нужны остатки, товар в пути, недельные выкупы и условия закупки на одну дату.'
export function supplySections(d:NativeFinancePreview) {
  const docs=d.documentReview?.documents
  if(!docs?.some(x=>x.status==='accepted')||docs.some(x=>!['accepted','duplicate'].includes(x.status)))return []
  const p=d.ownerPlan
  if(!p)return hold(missing)
  if('hold' in p)return hold(p.hold)
  const day=d.intake?.periods.map(x=>x.split('/')[1]).sort().pop()
  if(day!==p.asOf||!p.rows.length||d.logisticsGrowth?.conflict||d.adReview?.conflict)return hold(missing)
  const amounts=[p.budget,p.free,p.reserve,p.effect,...p.rows.flatMap(r=>[r.spend,r.effect])]
  if(amounts.some(a=>!/^\d+$/.test(a))||p.rows.some(r=>!r.source.trim()||!r.group.trim()||
    r.qty<0||r.qty>r.need||r.qty%r.pack!==0||(r.qty>0&&r.qty<r.minimum)))return hold(missing)
  const rows=[...p.rows].sort((a,b)=>BigInt(a.effect)===BigInt(b.effect)?
    a.market.localeCompare(b.market)||a.sku.localeCompare(b.sku):BigInt(a.effect)>BigInt(b.effect)?-1:1)
  const sum=(k:'effect'|'spend')=>rows.reduce((s,r)=>s+BigInt(r[k]),BigInt(0))
  const keys=new Set(rows.map(r=>JSON.stringify([r.market,r.sku])))
  if(keys.size!==rows.length||sum('effect')!==BigInt(p.effect)||
    sum('spend')+BigInt(p.reserve)+BigInt(p.free)!==BigInt(p.budget))return hold('Сверьте состав партий и общий бюджет.')
  const title=(r:Item)=>names[r.market]+' · '+r.localSku
  const groups=new Map<string,Item[]>()
  for(const r of rows)groups.set(r.group,[...(groups.get(r.group)??[]),r])
  const first=rows[0]
  const queue=rows.slice().sort((a,b)=>{
    const risk=(r:Item)=>r.qty>0&&r.qty>Math.max(0,r.need-r.worstError)
    return Number(risk(b))-Number(risk(a))
  })
  return [
    {key:'owner-queue',title:'Что проверить перед закупкой',period:p.asOf,
     note:'Сначала партии, которые могут не продаться полностью при повторении максимальной ошибки. Это проверка сценария, не вероятность.',
     action:queue[0].qty?title(queue[0])+': сверьте выкупы и подтверждённые приходы перед оплатой.':title(queue[0])+': '+queue[0].reason,
     lines:queue.map(r=>{
       const excess=Math.max(0,r.qty-Math.max(0,r.need-r.worstError))
       return {label:title(r),amount:excess?'Под риском '+excess+' шт.':r.qty?'Партия укладывается в сценарий':'Пауза',
         refs:[r.source],role:'Не отдельный расход',detail:excess?
          'Если спрос окажется ниже на '+r.worstError+' шт., проверьте возможность уменьшить партию с учётом упаковки. Под оплату '+money(r.spend)+'.':r.reason}
     })},
    {key:'owner-supply',title:'План поставок на следующую неделю',period:p.asOf,
     action:title(first)+' · '+first.reason,
     note:'Общий бюджет '+money(p.budget)+'; вложить '+money(sum('spend'))+'; резерв '+money(p.reserve)+
      '; свободно '+money(p.free)+'. Расчётный вклад '+money(p.effect)+
      ' при продаже партии. Это сценарий, не полученная прибыль. Приоритет — вклад на рубль, без гарантии оптимума.',
     lines:rows.map(r=>({label:title(r),amount:r.qty?'Везти '+r.qty+' шт.':'Не отправлять',
       refs:[r.source],role:'Общий план — не суммировать повторно по магазинам',
       detail:'В наличии '+r.available+', в пути '+r.inbound+', потребность '+r.need+
        '. Упаковка '+r.pack+', минимум '+r.minimum+'. Вложить '+money(r.spend)+
        ', вклад '+money(r.effect)+'. '+r.reason}))},
    {key:'owner-weeks',title:'Динамика выкупов и проверка прогноза',period:p.asOf,
     action:'Сверьте следующую полную неделю с прогнозом. При дефиците сравнение недостоверно.',
     note:'Медиана трёх последних недель. Каждая историческая ошибка рассчитана без будущих данных.',
     lines:rows.map(r=>({label:title(r),amount:r.expected+' шт.',refs:[r.source],
       detail:'Недели от ранней к поздней: '+r.history.join(' → ')+'. Абсолютная ошибка по неделям: '+
        r.errors.join(' → ')+' шт. Максимум: '+r.worstError+' шт.'}))},
    {key:'owner-groups',title:'Товарные группы общего плана',period:p.asOf,
     action:'Сверьте соответствие артикулов общему SKU перед сборкой.',
     note:'Только подтверждённые группы. Итоги включают те же партии.',
     lines:Array.from(groups,([group,list])=>({label:group,amount:money(list.reduce((s,r)=>s+BigInt(r.effect),BigInt(0))),
       refs:list.map(r=>r.source),role:'Подытог',detail:Array.from(new Set(list.map(r=>r.sku))).map(sku=>
         sku+': '+list.filter(r=>r.sku===sku).map(title).join(', ')+'; свободный запас '+p.remaining[sku]+' шт.').join('; ')}))}
  ]
}
