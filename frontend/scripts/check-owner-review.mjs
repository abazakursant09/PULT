import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve(s,c,next){
  return next(c.parentURL?.includes('/lib/native-finance/')&&/^\.\/[-\w]+$/.test(s)?s+'.ts':s,c)
}})
const {ownerReview}=await import('../lib/native-finance/owner-review.ts')
const {financePreviewCsv}=await import('../lib/native-finance/reconciliation-csv.ts')
const row=(sku,realization,platformResult)=>({sku,realization,platformResult,
  realizationLabel:'Выручка',refs:['Лист 1, строка '+sku],missing:[]})
const rows=[row('2','75,00 ₽','−4,05 ₽'),row('3','25,00 ₽','1,00 ₽')]
const review=rows=>ownerReview({skuBasis:{period:'test',rows}})
const [loss,share]=review(rows)
assert.equal(loss.lines[0].amount,'−4,05 ₽')
assert.equal(share.lines[0].amount,'75,00%')
assert.deepEqual(review([...rows].reverse()),review(rows))
assert.deepEqual(review([...rows,rows[0]]),[])
assert(!review([{...rows[0],missing:['Нет данных']},rows[1]]).some(x=>x.key==='owner-negative'))
assert(!review([{...rows[0],realizationLabel:'Иное'},rows[1]]).some(x=>x.key==='owner-share'))
assert(financePreviewCsv({skuBasis:{period:'test',rows}}).includes('75,00%'))
const charge={label:'Доставка',refs:['Строка 2'],before:'15,01 ₽',after:'20,01 ₽',
  countBefore:2,countAfter:3,unit:'операция',action:'Сверить'}
const reviewFees=(r,total)=>ownerReview({logisticsGrowth:{period:'test',rows:r,total,emptyAction:'Нужны строки',note:''}})
assert.match(reviewFees([charge])[0].lines[0].detail,/22,52 ₽/)
const fewer={...charge,countAfter:1,after:'10,00 ₽'}
const expected='Число операций: −7,50 ₽; средний расход: +2,49 ₽'
assert(reviewFees([fewer])[0].lines[0].detail.includes(expected))
assert(reviewFees([fewer])[0].lines[0].detail.includes('составил бы 7,51 ₽'))
const csv=financePreviewCsv({logisticsGrowth:{period:'test',rows:[fewer],emptyAction:'Нужны строки',note:''}})
assert.equal(csv.split(expected).length-1,2)
assert.equal(reviewFees([charge],{...charge,label:'Всего'})[0].lines.length,1)
assert.deepEqual(reviewFees([charge,charge]),[])
assert.deepEqual(reviewFees([{...charge,refs:[]}]),[])
console.log('owner-review OK')
