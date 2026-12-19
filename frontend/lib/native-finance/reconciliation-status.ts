export type SourceConflict = {period:string; action:string; refs:string[]}

export type PriorityStatus = 'spend-increase' | 'seller-discount' | 'source-conflict' | 'missing-data'

export const priorityStatusText: Record<PriorityStatus,string> = {
  'spend-increase':'Расход вырос',
  'seller-discount':'Скидка за счёт продавца',
  'source-conflict':'Источники не сошлись',
  'missing-data':'Нужны данные для проверки',
}
