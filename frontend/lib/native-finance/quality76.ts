import type { Return75 } from './returns75'
export type Quality76 = Return75 & {
 lot:string; supplier:string; sold:number; review:string|null; damage:number; markdown:number; reimbursed:number; liable:boolean; options:{name:string;cost:number;prevented:number}[]
}
import type { Insight } from './types250'
import type { PulseShop } from './types'
import {lot76} from './lot76'
import {claim76} from './claim76'
import {voice76} from './voice76'
import {cost76} from './cost76'
import {choice76} from './choice76'
import {rate76} from './rate76'

export function quality76(shops:(PulseShop & {quality76?:Quality76[]})[]){
  const groups=['Партии риска','Претензии поставщику','Отзывы и возвраты','Стоимость возвратов','Как снизить потери','Доля и расходы'].map(name=>({name,rows:[] as Insight[]}))
  for(const shop of shops){
    const rows=shop.quality76
    const latest=rows?.filter(row=>row.period===shop.periods[1])??[]
    const calculators=[lot76,claim76,voice76,cost76,choice76,rate76]
    calculators.forEach((calc,i)=>{
      const found=rows?.length&&latest.length?calc(i===5?rows:latest,shop.id):[]
      if(found.length)groups[i].rows.push(...found)
      else groups[i].rows.push({store:shop.id,amount:null,status:'hold',title:'Нужны подтверждения',
        detail:'Недостаточно связанных данных для разбора «'+groups[i].name+'».',
        action:i===5?'Сопоставьте продажи и возвраты двух соседних периодов.':'Проверьте акт качества, партию, продажи и связанные строки возвратов.'})
    })
  }
  return groups
}
