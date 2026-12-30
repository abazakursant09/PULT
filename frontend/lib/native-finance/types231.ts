export type Fact={supplier:string;article:string;product:string;unit:string;date:string;qty:number;usable:number;cost:number;price:number;days:number;late:number|null}
export type Stat={supplier:string;article:string;product:string;unit:string;orders:number;qty:number;usable:number;cost:number;perGood:number|null;days:number;late:number;dated:number}
export type Cap={product:string;unit:string;supplier:string;article:string;price:number;ask:number|null;saving:number;reason:string}
