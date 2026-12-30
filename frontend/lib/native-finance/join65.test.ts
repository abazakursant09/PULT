import {join65} from './join65'
import type {PulseShop} from './types'

const base:PulseShop = {id:'a',label:'Тест',market:'ozon',revision:'r',count:1,
  periods:[],lines:[],suggestions:{}}
const run = (...shops:PulseShop[]) => join65({shops,entries:[],snapshot:null,goal:null})
const item = {sku:'001',market:'ozon',revenue:12345,balance:0}
const portfolio = {status:'ok',start:'2024-02-01',end:'2024-02-29',items:[item]}
const shop = {...base,signals:{portfolio}}
const second = {...base,id:'b',signals:{portfolio:{...portfolio,items:[{...item,balance:9,revenue:0}]}}}
const rows = run(shop,second)
if(run(shop,shop).length||run({...shop,periods:['2024-03-01/2024-03-31']}).length)throw Error('Дубль магазина или чужой период')
const wb={...shop,market:'wildberries',signals:{portfolio:{...portfolio,items:[{...item,market:'wildberries'}]}}}
if(!run(wb)[0].detail.includes('не свободный'))throw Error('Остаток WB не свободный')
if (rows.length !== 2 || rows[0].sku !== '001' || rows[0].store !== 'a' ||
    rows[0].amount !== BigInt(12345) || !rows[0].detail.includes('2024-02-29: 0 шт.') ||
    rows[1].store !== 'b' || rows[1].amount !== BigInt(0) || !rows[1].detail.includes('9 шт.'))
  throw new Error('Остатки и деньги разных магазинов должны быть разделены')

const balance = {sku:'001',date:'2024-02-29',units:4}
const turnover = {status:'ok',balances:[balance,{...balance,date:'2024-02-28',units:12}]}
const partial = {period:'2024-02',rows:[{sku:'001',realization:'123,45 ₽',realizationLabel:'Реализация',missing:[]}]}
const fallback = {...base,partial,signals:{turnover}}
const matched = run(fallback)
if (matched.length !== 1 || matched[0].amount !== BigInt(12345) || !matched[0].detail.includes('4 шт.'))
  throw new Error('Нужен только конечный срез, без суммы по дням')

const stale = {...shop,insightPeriods:['2024-01']}
const duplicate = {...base,signals:{portfolio:{...portfolio,items:[item,item]}}}
const conflict = {...base,signals:{portfolio,turnover}}
const missing = {...base,signals:{portfolio:{...portfolio,items:[{...item,balance:null}]}}}
const wrongDate = {...fallback,partial:{...partial,period:'2024-03'}}
const wrongSku = {...fallback,partial:{...partial,rows:[{...partial.rows[0],sku:'1'}]}}
if (run(base,stale,duplicate,conflict,missing,wrongDate,wrongSku).length)
  throw new Error('Нет однозначного совпадения по магазину, SKU и дате')
