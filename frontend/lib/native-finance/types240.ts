export type Mode='price'|'ads'|'freight'
export type Model={kind:Mode;qty:number;after:bigint;variable:bigint;fixed:bigint;target:bigint}
export type Scenario={model:Model;low:bigint;base:bigint;high:bigint;threshold:number|null;lost:number|null}
export type Saved={scope:string;store:string;market:string;sku:string;unit:string;period:string;basis:string;after:string;kind:Mode;target:string;gain:string;threshold:number|null}
