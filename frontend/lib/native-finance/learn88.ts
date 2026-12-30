import {bias88} from './bias88'
import {profile88} from './profile88'
import {gate88} from './gate88'
import {guard88,cap88} from './guard88'
import {formatDriverMoney as rub} from './money'
import type {Econ82} from './economy82'
import {full87,revision87} from './score87'

export type Point88={month:string;qty:number;profit:number;error:string;scope?:string;revision?:string}
export function points88(prior:unknown,old:Econ82,now:Econ82,raw:bigint,scope?:string):Point88[]{
  if(!full87(now.period)||!Number.isSafeInteger(now.profit)||!Number.isSafeInteger(now.qty)||now.qty!<=0)return []
  const point={month:now.period,qty:now.qty!,profit:now.profit!,error:String(BigInt(now.profit!)-raw),scope,revision:revision87(now)}
  if(!Array.isArray(prior)||!prior.length||prior.length>24)return [point]
  const last=prior[prior.length-1]
  if(!last||last.profit!==old.profit||last.qty!==old.qty||last.month!==old.period||
     last.revision!==revision87(old))return [point]
  let end=Date.parse(now.period.slice(0,10))
  for(const x of [...prior].reverse()){
    if(!x||x.scope!==scope||typeof x.month!=='string'||!Number.isSafeInteger(x.qty)||x.qty<=0||!Number.isSafeInteger(x.profit)||
       typeof x.error!=='string'||! /^-?\d{1,32}$/.test(x.error))return [point]
    const start=new Date(end)
    start.setUTCMonth(start.getUTCMonth()-1)
    if(x.month!==start.toISOString().slice(0,10)+'/'+new Date(end-86400000).toISOString().slice(0,10))return [point]
    end=+start
  }
  return [...prior.slice(-23),point]
}

export function learn88(history:Point88[],base:bigint,low:bigint,high:bigint,cost:number|null,qty:number,stock:number|null){
  const errors=history.map(x=>BigInt(x.error))
  const train=errors.slice(0,-2),validation=errors.slice(-2)
  const delta=train.length>=2?bias88(train):0n
  const ok=delta!==0n&&gate88(validation,delta)&&base+delta>=low&&base+delta<=high&&base>0n&&base+delta>0n
  const applied=ok?delta:0n
  const loss=(d:bigint)=>validation.reduce((s,e)=>s+(e>d?e-d:d-e),0n)
  const message=errors.length<4?'Без поправки: нужно минимум четыре сверки подряд.':
    'Обучение: '+train.length+' мес. Проверка на двух следующих: сумма абсолютных ошибок '+rub(loss(0n))+' → '+rub(loss(delta))+
    '. '+(ok?'Поправка к вкладу: '+rub(delta,true)+'.':'Сохраняем исходную модель: нет устойчивого улучшения в допустимых границах.')
  const conservative=base+(applied<0n?applied:0n)
  const cap=cap88(cost,qty,stock,errors,conservative)
  return {applied,cap,note:'Сверено месяцев: '+errors.length+'. '+(history.length?profile88(history.map(x=>x.qty))+' ':'')+message+
    '\n'+guard88(cost,qty,stock,errors,conservative)}
}
