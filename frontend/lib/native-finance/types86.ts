export type Cycle86={id:string;cost:bigint;gain:bigint;max:number;stock:number;demand:number;days:number;lead:number;lag:number;shipping:bigint|null}
export type Shock86={drop:number;delay:number;freight:number;returns:number}
export type Policy86='roi'|'speed'|'gain'
export type Trade86={id:string;n:number;order:number;sale:number;paid:number;spend:bigint;gain:bigint}
export type Result86={policy:Policy86;cash:bigint;gain:bigint;spent:bigint;trades:Trade86[]}
