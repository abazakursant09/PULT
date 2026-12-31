// Run: node frontend/scripts/coverage587.cjs (esbuild via frontend or NODE_PATH).
// Exercise the real algorithms on the repository's synthetic fixtures, including
// the original assertions. The observer only records results, never changes them.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {buildSync} = require('esbuild')
const base = path.resolve(__dirname,'../lib/native-finance')
const cases = {
  1:'growth62', 2:'loss62', 3:'saving62', 4:'options62', 5:'verify62', 7:'bridge63',
  8:'recover63', 10:'audit63', 13:'leak64', 15:'calibrate64', 16:'join65', 17:'sku65',
  18:'deficit65', 19:'claim65', 22:'rank67', 24:'price67', 25:'ads67', 27:'plan67',
  29:'speed68', 30:'stock68', 34:'adjust69', 38:'drag70', 39:'price70', 40:'ads70',
  41:'demand70', 47:'best72', 50:'reasons75', 51:'prevent75', 52:'check75',
  65:'demand78', 66:'date78', 67:'fund78', 68:'guard78', 69:'backup78', 70:'calendar78',
  71:'forecast79', 72:'pool79', 73:'capital79', 74:'cash79', 75:'slow79', 76:'learn79',
  77:'match80', 78:'history80', 79:'season80', 80:'move80', 81:'mix80', 82:'actual80',
  106:'plan85', 118:'forecast87', 139:'owner184'
}

// 106: floor(11 * .9) - 3 = 6 eligible, but 500 kopecks buys only 5.
// Conservative unit contribution min(floor(560/11),720/12) = 50 kopecks.
const lotScenario = `
import { plan85 } from './plan85'
const old = {sku:'001',period:'2026-01-01/2026-01-07',barcode:'01',pack:1,name:null,
  qty:11,sales:3300,net:1660,ads:null,logistics:null,refunds:0,stock:2,refs:['Акт 1'],missing:[],
  unit:100,extra:0,cogs:1100,profit:560,commission:null,storage:null,other:null,reason:''}
const now = {...old,period:'2026-01-08/2026-01-14',qty:12,sales:3600,net:1920,
  stock:3,cogs:1200,profit:720,refs:['Акт 2']}
const shop = {id:'test',market:'ozon',periods:[old.period,now.period]}
const [,orders] = plan85([{shop,current:[now],before:new Map([['001',old]]),duplicate:false}],
  {cash:600n,payments:0n,returns:0n,buffer:100n})
if(orders.length!==1 || orders[0].sku!=='001' || orders[0].amount!==250n) throw Error('106: состав заказа')
`

// Fixed regression expectations: status, signed kopecks, title, optional detail.
// Each fixture is independent; totals across sections are not meaningful.
const expected = {
  1: ["check","300","Доставка · рост расходов"],
  2: ["fact","-1500","SKU 001: вклад снизился на 15,00 ₽"],
  3: ["model","78","Сценарий экономии по SKU"],
  4: ["model","60","Цена"],
  5: ["fact","-125","Реклама: план и факт","отклонение: −9,25"],
  7: ["fact","-381","Изменение вклада: −3,81 ₽"],
  8: ["model","1800","001: план восстановления"],
  10: ["fact","200","Доставка · ошибка прогноза"],
  13: ["check","1","Доставка: расхождение с детализацией"],
  15: ["model","300","Доставка · прогноз на следующий период"],
  16: ["fact","12345","Продажи и остаток"],
  17: ["fact","9099","Остаток до себестоимости: 90,99 ₽"],
  18: ["fact","-200","Отрицательный вклад SKU"],
  19: ["fact","350","Непокрытый остаток компенсации"],
  22: ["fact","500","№1 по вкладу · 01"],
  24: ["model","105","Тест цены +5%"],
  25: ["fact","400","Вклад до расходов на рекламу"],
  27: ["fact","-1001","Вклад снизился · 002"],
  29: ["model","30","Вклад на 1 ₽ закупки за 30 дней: 0,30 ₽"],
  30: ["check","202","Риск затоваривания"],
  34: ["model","400","Стресс-сценарий следующего цикла"],
  38: ["fact","-800","Отрицательный вклад"],
  39: ["check","-199","Средняя цена, выкупы и вклад"],
  40: ["fact","250","Вклад после рекламы и без неё"],
  41: ["model",null,"Ориентир спроса: 12 шт.","Медиана выкупов за 3 цикла: 12 шт."],
  47: ["fact","-99","Отрицательный вклад"],
  50: ["check","610","Повторная причина: Не подошёл размер"],
  51: ["model","321","Предел затрат на предотвращение одного возврата"],
  52: ["fact","30","Возвраты · 001"],
  65: ["model",null,"Прогноз на 7 дней · 001","продажи за 7 дней: 12 шт."],
  66: ["model",null,"А · заказать 5 шт. 2024-02-27","приёмка 2024-03-04"],
  67: ["model","1000","Единый бюджет закупки"],
  68: ["check","300","Закупка сверх спроса"],
  69: ["model",null,"Резерв на замену · Основной","заменить до 3 из 10 шт."],
  70: ["model","250","2028-02-27 · А · 01"],
  71: ["model","74148","Спрос на 30 дней по магазинам","Закупка: 148 шт."],
  72: ["model","1103","Общий склад · распределено 8 из 12 шт."],
  73: ["model","1000","Общий бюджет площадок"],
  74: ["model","100","Календарь денег · все магазины"],
  75: ["model","480","Избыток запасов по магазинам"],
  76: ["fact","-1899","Итог завершённого цикла"],
  77: ["fact",null,"Сопоставление товаров по площадкам","Подтверждено групп: 1. Карточек без пары: 1."],
  78: ["fact",null,"Озон · 001 · 2025-12 → 2026-01","Продажи: 10 → 13 шт. (+3)"],
  79: ["model",null,"Озон · сезонность на 2025-01: 100%","2024-01: 130 шт. за 26 дн."],
  80: ["model","101","Перемещения в общем плане"],
  81: ["model","135","Единый план действий"],
  82: ["fact","-450","Исполнение плана","Сверено действий: 2 из 2"],
  106: ["model","250","Закупить 5 шт. · 5,00 ₽","План: 5 × 1,00 ₽ = 5,00 ₽"],
  118: ["fact","1000","В диапазоне","план: 190,00"],
  139: ["fact","50","После решения · +0,50 ₽","Проверить скидку"],
}


const records = {}
function capture(id,result) {
  const rows = id===34 ? result.rows : id===118 ? result[3] : id===106 ? result[1] : result
  for(const r of Array.isArray(rows)?rows:[]) {
    if(!['fact','model','check'].includes(r?.status)) continue
    const list = records[id] ??= []
    list.push([r.status,r.amount==null?null:String(r.amount),r.title,r.detail])
  }
}
for(const [key,fn] of Object.entries(cases)) {
  const id = Number(key)
  const file = fn+'.test.ts'
  const source = id===106 ? lotScenario : fs.readFileSync(path.join(base,file),'utf8')
  const input = source.replace(new RegExp('import\\s*\\{[^}]*?\\b'+fn+'\\b[^}]*\\}'), m=>m.replace(fn,fn+' as real587'))
  assert.notEqual(input,source,'missing import')
  const contents = input+'\nfunction '+fn+'(...args){const result=real587(...args);capture587(result);return result}'
  const code = buildSync({stdin:{contents,loader:'ts',resolveDir:base,sourcefile:file},
      platform:'node',bundle:true,format:'cjs',write:false,logLevel:'silent'}).outputFiles[0].text
  new Function('capture587','require','module','exports',code)(r=>capture(id,r),require,{exports:{}},{})
}
function rub(amount) {
  const abs = BigInt(amount) < 0n ? -BigInt(amount) : BigInt(amount)
  return (BigInt(amount)<0n?'-':'') + (abs/100n) + ',' + String(abs%100n).padStart(2,'0') + ' ₽'
}
assert.equal(Object.keys(cases).length,50)
assert.deepEqual(Object.keys(cases),Object.keys(expected))
let passed = 0
for(const [id,fn] of Object.entries(cases)) {
  const [status,cents,title,criterion] = expected[id]
  const row = records[id]?.find(([s,n,t,d]) => s===status && n===cents && t===title &&
    (!criterion || d.includes(criterion)))
  assert(row, 'Нет ожидаемого результата '+id+' '+fn+' '+JSON.stringify(expected[id]))
  assert(cents!==null || criterion)
  console.log([id,fn,status,title,cents===null?criterion:rub(cents)].join(' | '))
  passed++
}
console.log('PASS '+passed+'/50')
