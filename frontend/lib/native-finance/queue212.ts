export function queue<T extends {id:string,net:number}>(items:T[]):T[] {
  const unique = new Map<string, T>()
  const blocked = new Set<string>()
  for (const item of items) {
    const {id, net} = item
    if (typeof id !== 'string' || !id.trim() || blocked.has(id)) continue
    const previous = unique.get(id)
    if (!Number.isSafeInteger(net) || net <= 0 || (previous && previous.net !== net)) {
      unique.delete(id)
      blocked.add(id)
    } else if (!previous) {
      unique.set(id, item)
    }
  }
  return Array.from(unique.values()).sort((a, b) =>
    b.net - a.net || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}
