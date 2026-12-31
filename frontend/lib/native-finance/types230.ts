export type Item={article:string;unit:string;qty:number;price:number;amount:number;row:number}
export type Doc={kind:'invoice'|'note';supplier:string;number:string;orderId:string;items:Item[];total:number}
export type Issue={article:string;row:number|null;message:string;excess:number}
export type Recovery={refund:number;replaced:number[]}
