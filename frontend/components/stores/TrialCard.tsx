import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import {simulate,type Trial} from '@/lib/native-finance/scenario'

export function TrialCard({trial:t,cost,sku}:{trial:Trial;cost:bigint|null;sku:string}){
  if(cost===null)return <p>Для сравнения цен уточните текущую себестоимость · {sku}.</p>
  const {base,cases,central,maxOrders,blocked,threshold,ads}=simulate(t,cost)
  const diff=central.value-base.value
  const spread=cases.some(r=>r.value<=base.value)
  const pct=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%'
  return <section aria-label="Сценарии на неделю" className="space-y-2 border-t py-3 text-sm">
    <h3 className="font-semibold text-xl">{sku} · следующая неделя</h3>
    <p><b>{blocked?'Отложить смену цены.':diff<=BigInt(0)?'Не повышать цену.':spread?'Проверить цену на небольшой группе.':'Рассмотреть повышение цены.'}</b>{' '}
      {blocked?'Свободно '+t.stock+' шт., для всех сценариев нужно '+maxOrders+' шт. Расчёт ограничен остатком.':
        'Базовый сценарий: '+rub(diff,true)+' к текущей цене. '+(spread?'При слабом спросе преимущество может исчезнуть.':'')}</p>
    <p>В сопоставимых группах при росте поступления после комиссии с {rub(BigInt(t.base))} до {rub(BigInt(t.test))}
      {' '}выкупы изменились с {t.control} до {t.treated} ({pct(100*(t.treated/t.control-1))}). За этими ценами прогноз не строим.</p>
    <p>При текущей цене: {String(base.sold)} выкупов · вклад {rub(base.value)}. {threshold!==null?
      'Чтобы сохранить вклад, нужно от '+threshold+' выкупов. Допустимое снижение: '+(base.sold-threshold)+' шт.':
      'Допустимое снижение не подтверждено.'}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {cases.map((r,i)=><div className="border rounded p-3" key={i}>
        <b>{['Слабый спрос','Базовый','Сильный спрос'][i]}</b>
        <p className="text-xl">{rub(r.value)}</p>
        <p>Выкупы: {String(r.sold)} из {String(r.orders)} отгрузок</p>
        <p>Возвраты: {String(r.returns)} · обратно {rub(r.reverse)}</p>
      </div>)}
    </div>
    <p>Доля возвратов в закрытых партиях: {t.rates.map(n=>pct(n/100)).join(' / ')}. Вклад учитывает себестоимость, доставку в обе стороны и недельные затраты. До налогов. Не прибавляйте к итогу отчёта.</p>
    <p><b>Реклама · отдельный тест.</b> {ads&&t.ads?
      'Без рекламы '+t.ads.control+' выкупов, с ней '+t.ads.exposed+'. Прирост '+ads.lift+', площадка отнесла к рекламе '+t.ads.attributed+'. Дополнительный вклад '+rub(ads.gain,true)+'. '+(ads.overlap?'Возможное пересечение с органикой: '+ads.overlap+' выкупов. Это оценка, не доказательство. ':'')+(ads.gain<=BigInt(0)?'Не увеличивать бюджет.':''):
      'Нет сопоставимой группы без рекламы. Окупаемость и пересечение с органикой не рассчитаны.'}</p>
    <p><b>Поправка спроса:</b> {t.raw} → {t.demand} выкупов. За {t.runs} контрольных недель сумма абсолютных ошибок: без поправки {t.baselineError}, с поправкой {t.correctedError}. {t.shift?'Применена медиана трёх последних ошибок.':'Поправка не применена.'}</p>
  </section>
}
