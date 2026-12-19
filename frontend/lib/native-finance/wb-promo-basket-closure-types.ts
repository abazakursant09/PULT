import type {WbVarianceFact} from './wb-promo-variance'

export type WbBasketClosureSku={sku:string;fact:WbVarianceFact|null;ordinary:bigint|null;reason?:string}
export type WbBasketClosureLine={key:string;campaign:string;kind:'cost'|'credit';amount:string;ref:string;period:string}
export type WbBasketSharedEvidence={
  documents:{document:string;period:string;verified:boolean;ref:string}[];
  rows:WbBasketClosureLine[];
  unresolved:{campaign:string|null;ref:string;period:string;reason:string}[];
}
export type WbBasketClosurePart={kind:'sku'|'cost'|'credit';delta:bigint;refs:string[]}
export type WbBasketClosureIssue={message:string;ref?:string}
export type WbBasketClosureResult={
  status:'partial'|'complete';
  through:string|null;
  plan:bigint|null;
  skuSubtotal:bigint|null;
  verifiedSkus:string[];
  cost:bigint|null;
  credit:bigint|null;
  fact:bigint|null;
  delta:bigint|null;
  ordinary:bigint|null;
  vsOrdinary:bigint|null;
  budget:bigint|null;
  actualSpend:bigint|null;
  overrun:bigint|null;
  spendChange?:{planned:bigint;sku:bigint;shared:bigint};
  parts:WbBasketClosurePart[];
  issues:WbBasketClosureIssue[];
}
