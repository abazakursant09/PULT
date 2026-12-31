import type { Choice } from './types239'

const priority: Choice['kind'][] = ['freight', 'ads', 'price', 'returns']

export function select(input: Choice[]): { ordered: Choice[]; best: Choice | null } {
  // null marks a conflict permanently, even if a later row repeats the first.
  const byKind = new Map<Choice['kind'], Choice | null>()
  for (const choice of input) {
    const previous = byKind.get(choice.kind)
    if (previous === undefined) {
      byKind.set(choice.kind, choice)
    } else if (previous && (previous.title !== choice.title || previous.detail !== choice.detail ||
        previous.gain !== choice.gain || previous.target !== choice.target)) {
      byKind.set(choice.kind, null)
    }
  }

  const ordered = [...byKind.values()].filter((choice): choice is Choice => choice !== null)
  const positive = (choice: Choice) => choice.gain !== null && choice.gain > 0n ? choice.gain : 0n
  ordered.sort((a, b) => {
    const left = positive(a)
    const right = positive(b)
    if (left !== right) return left > right ? -1 : 1
    return priority.indexOf(a.kind) - priority.indexOf(b.kind)
  })
  const best = ordered.find(choice => choice.kind !== 'returns' && positive(choice) > 0n) ?? null
  return { ordered, best }
}
