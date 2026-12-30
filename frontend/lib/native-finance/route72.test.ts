import { recognize72, route72 } from './route72'

const wb = recognize72([
  ['№ отчёта', 'Тип отчёта', 'ID магазина', 'К перечислению за товар'],
  ['701', 'Основной', '0012', '300'],
])
const ozon = recognize72([
  ['ID магазина', '0012'],
  ['ID начисления', 'Дата начисления', 'Тип начисления', 'SKU'],
  ['999', '01.03.2026', 'Продажа', '44'],
])
const ym = recognize72([
  ['Информация о бизнесе/ID магазинов', 'Номер заказа', 'Ваш SKU'],
  ['0012', '991', '123'], ['0012', '992', '124'],
])
for (const [market, evidence] of Object.entries({ wildberries: wb, ozon, yandex: ym })) {
  if (evidence.markets.join() !== market || evidence.ids.join() !== '0012' ||
      route72([evidence, evidence], market).blocked) throw Error('Не распознана форма ' + market)
}
if (!route72([wb, ozon]).blocked || !route72([ym], 'ozon').blocked ||
    !route72([ozon, recognize72([['ID магазина', '12']])], 'ozon').blocked)
  throw Error('Нельзя подтверждать чужую площадку или смешанные магазины')
const mixed = recognize72([['ID магазинов', 'ID транзакции', 'Сумма транзакции'],
  ['123', '1', '100'], ['234', '2', '100']])
if (!route72([mixed], 'yandex').blocked) throw Error('Разные магазины внутри одного отчёта')
const unknown = recognize72([['Ozon', 'WB', 'Яндекс Маркет'], ['SKU', 'Номер заказа'], ['12', '13']])
if (unknown.ids.length || unknown.markets.length || !route72([unknown]).files[0].includes('ID не определён'))
  throw Error('Нельзя выбирать магазин по SKU, номеру заказа или свободному тексту')
if (!route72([]).blocked) throw Error('Пустой комплект')

const header = ['ID магазинов', 'Номер заказа', 'Ваш SKU']
const match = recognize72([header, ['123','42','А']])
const auto = route72([match,match], 'yandex', '123')
if (auto.blocked || !auto.automatic) throw Error('Все файлы принадлежат открытому магазину')
for (const route of [
  route72([match], 'yandex', '124'),
  route72([match], 'ozon', '123'),
  route72([mixed], 'yandex', '123'),
  route72([ym], 'yandex', '12'),
  route72([match,recognize72([['ID магазина','124']])], 'yandex', '123'),
  route72([], 'yandex', '123'),
]) if (!route.blocked || route.automatic) throw Error('Конфликт или пустой набор нельзя подтвердить')

for (const route of [
  route72([match], 'yandex'),
  route72([match], undefined, '123'),
  route72([match,unknown], 'yandex', '123'),
  route72([match,recognize72([header])], 'yandex', '123'),
  route72([match,recognize72([['ID магазина','123']])], 'yandex', '123'),
  route72([recognize72([header,['123','42','А'],['','43','Б']])], 'yandex', '123'),
  route72([{...match,uncertain:true}], 'yandex', '123'),
]) if (route.blocked || route.automatic) throw Error('Нужен ручной контроль без запрета отправки')

const inline = recognize72([['Идентификатор магазина: 123'],
  ['ID начисления','Дата начисления','Тип начисления']])
if (!route72([inline],'ozon','123').automatic) throw Error('Явный ID Ozon')
