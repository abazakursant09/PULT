import type {Shop82} from './economy82'
import {key85} from './plan85'

export type Terms86=Record<string,[number,number]>
export const scope86=(shops:Shop82[])=>key85(shops)
export function read86(key:string,disk?:Pick<Storage,'getItem'>):Terms86{
  const result:Terms86=Object.create(null)
  try{
    const data=JSON.parse(key&&disk?.getItem('turn86:'+key)||'{}')
    for(const [id,x] of Object.entries(data))
      if(Array.isArray(x)&&x.length===2&&x.every(v=>Number.isInteger(v)&&v>=0&&v<=365))result[id]=[x[0],x[1]]
  }catch{}
  return result
}
