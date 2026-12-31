import {useState} from 'react'
import {mark148,type Choice148} from '@/lib/native-finance/follow148'
import {key85} from '@/lib/native-finance/plan85'
import {parse85} from '@/lib/native-finance/budget85'
import type {Shop82} from '@/lib/native-finance/economy82'

export function Action148({shop,shops,card,target}:{shop?:Shop82;shops:Shop82[];card:Choice148;target:boolean}){
  const [message,say]=useState('')
  const m=card.mark148
  if(!target&&(!m||!shop))return null
  return <div className="space-y-2 mt-3">
    {target?<form onSubmit={e=>{
      e.preventDefault()
      const value=String(new FormData(e.currentTarget).get('goal')??'').trim()
      const key=key85(shops)
      if(!key||value&&!parse85(value))return say('Проверьте магазины и положительную сумму в рублях.')
      try{
        if(value)localStorage.setItem('goal148:'+key,value)
        else localStorage.removeItem('goal148:'+key)
        window.dispatchEvent(new Event('history241'))
        say(value?'Цель обновлена.':'Цель снята.')
      }catch{say('Нет доступа к локальной памяти.')}
    }}>
      <label>Цель по вкладу, ₽ <input className="decision-tool w-32" name="goal" inputMode="decimal"/></label>
      <button type="submit" className="decision-tool">Пересчитать цель</button>
    </form>:<button type="button" className="decision-tool" onClick={()=>{
      try{say(mark148(localStorage,shop!,m!)?'Действие отмечено. Сравните результат в разделе «Решения собственника» после загрузки следующего месяца.':'Для этого товара уже отмечено действие за месяц.')}
      catch{say('Не удалось сохранить. Проверьте память браузера.')}
    }}>Отметить действие выполненным</button>}
    <p className="s61hint" role="status">{message||(target?'Оставьте поле пустым, чтобы снять цель.':'Одно действие на товар в месяц. После следующей загрузки сравните результат.')}</p>
  </div>
}
