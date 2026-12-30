import {learn88,points88} from './learn88'
import type {Econ82} from './economy82'
const test=(values:number[])=>learn88(values.map((v,i)=>({month:String(i),error:String(v),profit:1000+v,qty:10})),1000n,800n,1200n,100,10,0)
if(test([100,100,100]).applied!==0n)throw Error('short')
if(test([100,100,100,100]).applied<=0n)throw Error('consistent')
if(test([100,100,100,-1]).applied!==0n)throw Error('reversal')
if(test([1000,1000,1000,1000]).applied!==0n)throw Error('range')
const a={period:'2026-01-01/2026-01-31',qty:1,profit:100} as Econ82
const b={...a,period:'2026-02-01/2026-02-28'}
const past=points88([],a,a,70n)
if(points88(past,a,b,70n).length!==2||points88(past,{...a,qty:2},b,70n).length!==1)throw Error('revision')

