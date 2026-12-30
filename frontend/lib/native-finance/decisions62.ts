import type {Context, Insight} from './types250'
import {growth62} from './growth62'
import {loss62} from './loss62'
import {saving62} from './saving62'
import {options62} from './options62'
import {priority63} from './priority63'
import {recover63} from './recover63'
import {bridge63} from './bridge63'
import {owner63} from './owner63'
import {capital63} from './capital63'
import {audit63} from './audit63'
import {verify62} from './verify62'
import {native64} from './native64'
import {net64} from './net64'
import {leak64} from './leak64'
import {liquid64} from './liquid64'
import {calibrate64} from './calibrate64'
import {action64} from './action64'
import {join65} from './join65'
import {sku65} from './sku65'
import {deficit65} from './deficit65'
import {claim65} from './claim65'
import {month65} from './month65'
import {top61} from './top61'
import {step61} from './step61'
import {formatDriverMoney as money} from './money'

import {products66} from './products66'
import {assort67} from './assort67'
import {inventory71} from './inventory71'
import {parity71} from './parity71'
import {conflict71} from './conflict71'
import {audit71} from './audit71'
import {value71} from './value71'
import {best72} from './best72'
import {track72} from './track72'
import {why73} from './why73'
import {effect73} from './effect73'
import {returns74} from './returns74'
import {prevention75} from './returns75'
import {quality76} from './quality76'
import {suppliers77} from './suppliers77'
import {plan78} from './plan78'
import {business79} from './business79'
import {business80} from './business80'
import {native81} from './native81'
import {economy82} from './economy82'
export function decisions62(ctx:Context,disk?:Pick<Storage,'getItem'|'setItem'>):{name:string;rows:Insight[]}[]{
  if(!ctx.shops.length)return []
  const growth=growth62(ctx),loss=loss62(ctx),saving=saving62(ctx),options=options62(ctx),verified=verify62(ctx)
  const leaks=leak64(ctx), claims=claim65(ctx), deficits=deficit65(ctx)
  const issues=[...deficits,...claims.map(r=>r.status==='fact'?{...r,status:'check' as const}:r)].filter(r=>r.status!=='hold')
  const ranked=priority63([...issues,...leaks.filter(r=>r.status==='check'),...saving,...options,...loss,...growth])
  const covered=new Set(ranked.filter(r=>r.status!=='hold').map(r=>r.store))
  const fallback=top61(ctx.shops.filter(s=>!covered.has(s.id))).map((r):Insight=>{
    const shop=ctx.shops.find(s=>s.id===r.store)!
    const step=step61(shop,r.key)
    return {store:r.store,title:r.title,status:'check',amount:r.delta,
      detail:money(r.before)+' → '+money(r.after)+'. '+r.period+'. Источник: '+r.ref,
      action:step.action.split(' Источник: ')[0]}
  })
  const priority=action64(ctx,[...ranked.filter(r=>r.status!=='hold'),...fallback,...ranked.filter(r=>r.status==='hold')])
  const base:{name:string;rows:Insight[]}[]=[
    {name:'С чего начать',rows:priority},
    {name:'Расходы и продажи',rows:growth},
    {name:'Потери по товарам',rows:loss},
    {name:'Где сэкономить',rows:saving},
    {name:'Варианты действий',rows:options},
    {name:'План и факт',rows:verified},
    {name:'Итог магазина',rows:owner63(ctx)},
    {name:'Из чего сложился итог',rows:bridge63(ctx)},
    {name:'Как вернуть вклад',rows:recover63(ctx)},
    {name:'Общий бюджет',rows:capital63(ctx)},
    {name:'Точность прогноза',rows:audit63(ctx)},
    {name:'Из XLSX',rows:native64(ctx)},
    {name:'Прибыль собственника',rows:net64(ctx)},
    {name:'Проверка списаний',rows:leaks},
    {name:'Запас денег',rows:liquid64(ctx)},
    {name:'Поправка к прогнозу',rows:calibrate64(ctx)},
    {name:'Остатки и продажи',rows:join65(ctx)},
    {name:'Экономика SKU',rows:sku65(ctx)},
    {name:'Убыточные товары',rows:deficits},
    {name:'Компенсации',rows:claims},
    {name:'План на 30 дней',rows:month65(ctx,[...issues,...priority,...claims])},
    {name:'Расчёт по товару',rows:products66(ctx.shops,disk)},
    ...assort67(ctx.shops,disk),
  ]
  const resolved=conflict71(base)
  const {sections}=resolved
  const audit=audit71(sections)
  if(audit.some(r=>r.status==='check')){
    sections[37]={...sections[37],rows:[{title:'Итог не подтверждён',status:'hold',amount:null,
      detail:'Суммы по товарам не совпадают.',action:'Откройте «Сверка сумм» и проверьте строки отчётов.'}]}
  }
  const evaluation={name:'Отдача закупки',rows:value71(sections)}
  const options73=[...sections,evaluation]
  const changes=why73(ctx.shops,track72(ctx.shops,sections,disk),sections)
  const shortlist=effect73(best72(options73),options73).map(row=>{
    const loss=sections[38].rows.find(x=>x.store===row.store&&x.sku===row.sku&&x.title===row.title&&x.amount===row.amount)
    const match=loss&&changes.find(x=>x.store===row.store&&x.sku===row.sku&&x.status==='fact'&&x.amount===row.amount&&x.detail.includes('Вклад статей:'))
    return match?{...row,action:match.action}:row
  })
  const economics=economy82(ctx.shops,disk)
  const result:{name:string;rows:Insight[]}[]=[...sections,
    {name:'Комплект отчётов',rows:inventory71(ctx.shops,sections)},
    {name:'Возможности площадок',rows:parity71(ctx.shops,sections)},
    {name:'Согласованность решений',rows:resolved.issues.length?resolved.issues:[{
      title:'Нет приостановленных решений',status:'check',amount:null,
      detail:'В доступных рекомендациях не выявлено конфликтов закупки с убытками или нехваткой денег.',
      action:'Перед заказом проверьте комплект отчётов и бюджет.'}]},
    {name:'Сверка сумм',rows:audit},
    evaluation,
    {name:'Приоритеты по деньгам',rows:shortlist},
    {name:'Результат после загрузки',rows:changes},
    {name:'Возвраты и прибыль',rows:returns74(ctx.shops)},
    ...prevention75(ctx.shops),...quality76(ctx.shops),...suppliers77(ctx.shops),...plan78(ctx.shops),...business79(ctx.shops),...business80(ctx.shops),...native81(ctx.shops),...economics]
  const blocked=new Set<string>()
  for(const issue of economics[0].rows){
    if(issue.status!=='hold'||issue.title!=='Нужна сверка начислений'||!issue.store)continue
    if(blocked.has(issue.store))continue
    blocked.add(issue.store)
    for(const section of result.slice(0,89)){
      const retained=section.rows.filter(r=>r.store&&r.store!==issue.store)
      if(retained.length!==section.rows.length)section.rows=[...retained,issue]
    }
  }
  return result
}
