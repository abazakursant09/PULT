import { test } from 'vitest'
import {strict as assert} from 'node:assert'
import {renderToStaticMarkup} from 'react-dom/server'
import {StoreMoney584} from './StoreMoney584'
import {native64} from '../../lib/native-finance/native64'
import type {Insight} from '../../lib/native-finance/types250'

const period='2026-02-01/2026-02-28'
const prior='2026-01-01/2026-01-31'
const shop={id:'a',label:'A',market:'ozon',count:1,revision:'one',periods:[prior,period],suggestions:{},
  lines:[{key:'delivery',title:'Доставка',before:100,after:1250,ref:'Лист 1, строка 4',times:1,basis:[],points:[]}]}
const expenses=native64({shops:[shop],entries:[],goal:null,snapshot:null})
const summary:Insight={store:'a',status:'hold',title:'Вклад',detail:period+' · отчёт',action:'Сверьте',amount:null}
const fact:Insight={...summary,status:'fact',amount:2500n}
const props={store:'a',period,summary,profits:[] as Insight[],expenses,charges:[] as Insight[]}
const show=(change:Partial<typeof props>={})=>renderToStaticMarkup(<StoreMoney584 {...props} {...change}/>)

test('показывает подтверждённый расход, включая нулевой', () => {
  assert.match(show(),/Доставка.*12,50 ₽.*Прибыль пока не рассчитана/)
  assert.match(show({expenses:[{...expenses[0],amount:0n}]}),/0,00 ₽/)
  assert.match(show({expenses:[{...expenses[0],title:'Реклама'}]}),/Реклама.*12,50 ₽/)
})

test('отличает вклад товаров от прибыли магазина', () => {
  assert.match(show({summary:fact}),/Вклад товаров.*25,00 ₽.*Прибыль пока/)
  assert.match(show({summary:fact,profits:[{...fact,amount:-120n}]}),/Прибыль магазина.*−1,20 ₽/)
})

test('отсекает неподходящие источники и неоднозначные начисления', () => {
  const sku={...fact,sku:'S1',detail:period+' · начислено 25,00 ₽ Источник: лист 2'}
  assert.match(show({expenses:[],charges:[sku]}),/Начислено по SKU S1.*25,00 ₽/)
  for(const bad of [{store:'b'},{status:'model' as const},{status:'hold' as const},{detail:prior+': Источник: строка 1'},{detail:period+': без ссылки'}]){
    assert.match(show({expenses:[{...expenses[0],...bad}],profits:[fact]}),/Нужны данные.*Прибыль пока/)
  }
  assert.match(show({expenses:[],charges:[sku,sku]}),/Нужны данные/)
  assert.match(show({summary:fact,profits:[{...fact,store:'b'}]}),/Прибыль пока/)
})
