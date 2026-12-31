import type {Row236} from './types236'
import type {PulseShop} from './types'
import type {Snapshot} from './home236'
export type Point={period:string;qty:number;sales:number;ads:number;delivery:number;fee:number;refunds:number;other:number;contribution:bigint;cost:bigint|null}
export type Outcome={period:string;kind:'price'|'ads'|'freight';expected:bigint;actual:bigint}
export type Entry={shop:PulseShop;row:Row236;points:Point[];outcomes:Outcome[];choices?:string[]}
export type Context={entries:Entry[];shops:PulseShop[];snapshot:Snapshot|null;goal:bigint|null}
export type Insight={title:string;detail:string;action:string;amount:bigint|null;status:'check'|'hold'|'model'|'fact';sku?:string;store?:string;group?:string}
