import { choose } from './choose240'
import type { Mode, Scenario } from './types240'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function make(kind: Mode, low = 10n, base = 20n): Scenario {
  return {
    model: { kind, qty: 10, after: 100n, variable: 30n, fixed: 10n, target: 50n },
    low, base, high: base + 10n, threshold: 8, lost: 2,
  }
}

const freight = make('freight'), ads = make('ads'), price = make('price')
const list = [price, ads, freight]
check(choose(list) === freight && list[0] === price, 'При равенстве приоритет у доставки без сортировки входа')
check(choose([price, ads]) === ads, 'Реклама приоритетнее цены')
const safer = make('price', 11n, 12n)
check(choose([freight, safer]) === safer, 'Сначала сравнивается нижняя оценка')
const higher = make('ads', 10n, 21n)
check(choose([higher, freight]) === higher, 'При одинаковой нижней оценке важнее базовая')
const huge = make('price', 10n, 9007199254740993n)
check(choose([make('freight', 10n, 9007199254740992n), huge]) === huge, 'Точное сравнение копеек')

check(choose([]) === null, 'Нет вариантов')
check(choose([make('ads', -1n), make('price', 0n, 0n)]) === null, 'Нет безопасного положительного эффекта')
const zero = { ...make('price', 0n, 1n), threshold: 10, lost: 0 }
check(choose([zero]) === zero, 'Допустима нулевая нижняя оценка')
for (const value of [null, -1, 1.5, NaN, Infinity, 11]) {
  check(choose([{ ...price, threshold: value }]) === null, 'Некорректный порог')
  check(choose([{ ...price, lost: value }]) === null, 'Некорректная потеря объёма')
}

const copy = { ...freight, model: { ...freight.model } }
const conflict = { ...copy, model: { ...copy.model, target: 51n } }
check(choose([freight, copy]) === freight, 'Точный повтор не суммируется')
check(choose([freight, conflict, copy]) === null, 'Повтор не снимает конфликт')
check(choose([conflict, ads, freight]) === ads, 'Конфликт исключает только спорный вид')
