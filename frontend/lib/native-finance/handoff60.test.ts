import {coverage456} from './coverage456'
import {prevention} from './prevention239'
import type {PulseShop} from './types'

const shop:PulseShop={id:'test',market:'ozon',label:'Test',periods:['2026-07-01/2026-07-31','2026-08-01/2026-08-31'],revision:'a',count:2,lines:[],suggestions:{}}
const forms=Object.fromEntries(shop.periods.map(p=>[p,['Начисления Ozon']]))
const [result]=coverage456({entries:[],shops:[{...shop,forms} as PulseShop],goal:null,snapshot:null})
if(result.status!=='hold'||result.detail.includes('0 из 0')||!result.action.includes('SKU'))throw Error('Покрытие без детализации')
const item=(order:string,outstanding:number)=>({order,ref:order,sku:'42',status:'open',outstanding})
const check=(...items:ReturnType<typeof item>[])=>prevention({...shop,returns219:{items}} as unknown as PulseShop,'42')
const a=item('a',1200),b=item('b',1000)
if(check()||check(a)||check(a,a)||check(a,b)?.gain!==1100n)throw Error('Нужны два разных возврата, без деления при пустой базе')

