import {recognize72,route72} from './route72'
for(const market of ['wildberries','ozon','yandex']){
 const evidence=recognize72([['Площадка',market,'ID магазина','7100','Период','2026-07-01/2026-07-31'],['Накладная','Партия','SKU'],['A','B','42']])
 if(evidence.ids.join()!=='7100'||!route72([evidence],market,'7100').automatic ||
    !route72([evidence],market,'7101').blocked || !route72([evidence],market==='ozon'?'yandex':'ozon','7100').blocked)throw Error(market)
}
