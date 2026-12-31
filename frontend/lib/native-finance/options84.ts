export type Option84 = {
  label:string
  effect:bigint
  stress:bigint
  capital:bigint
  action:string
}
const cmp=(a:bigint,b:bigint)=>a===b?0:a<b?-1:1
export function compare84(a:Option84,b:Option84){
  return cmp(b.stress,a.stress)||cmp(a.capital,b.capital)||cmp(b.effect,a.effect)||a.label.localeCompare(b.label,'ru')
}
export function choose84(items:(Option84|null)[],limit?:bigint){
  return items.filter((o):o is Option84=>o!==null&&o.stress>0n&&o.effect>=o.stress&&
    o.capital>=0n&&(limit===undefined||o.capital<=limit)).sort(compare84)
}
