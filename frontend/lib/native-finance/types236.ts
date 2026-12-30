import type {ProfitSku} from './types'
export type Row236={item:ProfitSku;ready:boolean;before:bigint;after:bigint;cost:bigint|null;beforeCost?:bigint|null}
export type Metric236={key:string;label:string;before:number;after:number;direction:'up'|'down';ref:string}
export type Risk236=Metric236&{loss:number}
export type Action236={id:string;title:string;detail:string;amount:number|null;tab:number;priority:number}
