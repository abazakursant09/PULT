import { clearSession } from '../session'

type Version570 = {value:string; revision:number}

function revision570(data:unknown):number {
  const revision = (data as Version570 | null)?.revision
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
    throw Error('Некорректная версия записи')
  return revision
}

function version570(data:unknown):Version570 {
  const value = (data as Version570 | null)?.value
  if (typeof value !== 'string') throw Error('Некорректная запись истории')
  return {value, revision:revision570(data)}
}

async function request570(path:string, body?:object):Promise<unknown> {
  const response = await fetch('/api/finance-history'+path, {
    method:body ? 'POST' : 'GET', credentials:'include', cache:'no-store',
    headers:{Accept:'application/json','Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    if (response.status===401 && typeof window!=='undefined') {
      clearSession()
      window.location.href='/login?reason=session_expired'
    }
    const message = response.status===409 ? 'История изменилась. Обновите данные и повторите.'
      : response.status===401 ? 'Сеанс завершён. Войдите снова.'
      : response.status===403 ? 'Нет доступа к истории магазина.'
      : 'Не удалось обновить историю магазина.'
    throw Object.assign(Error(message), {status:response.status})
  }
  return response.json()
}

async function snapshot570() {
  const data = await request570('')
  if (!data || typeof data!=='object' || Array.isArray(data)) throw Error('Некорректная история магазина')
  return Object.entries(data).map(([key,row])=>[key,version570(row)] as const)
}

export function create570() {
  let seen = new Map<string,number>()
  let queue = Promise.resolve()
  function serial<T>(work:()=>Promise<T>):Promise<T> {
    const result = queue.then(work)
    queue = result.then(()=>{},()=>{})
    return result
  }

  async function save(path:string, key:string, fields:{value:string}|{revision:number}) {
    const expected = seen.get(key) ?? 0
    const reply = await request570(path,{key,...fields,expected})
    const revision = revision570(reply)
    if (revision < expected) throw Error('Получена устаревшая версия записи')
    seen.set(key,revision)
    return {revision}
  }

  function bridge(entry?:[string,string]):Promise<any> {
    if (entry) {
      const [key,value] = entry
      return serial(()=>save('',key,{value}))
    }
    return serial(async()=>{
      const rows = await snapshot570()
      seen = new Map(rows.map(([key,row])=>[key,row.revision]))
      return Object.fromEntries(rows.map(([key,row])=>[key,row.value]))
    })
  }

  function poll():Promise<boolean> {
    return serial(async()=>{
      const data = await request570('/revisions')
      if (!data || typeof data!=='object' || Array.isArray(data)) throw Error('Некорректный список версий')
      // Only a full read or acknowledged write can advance the editor's token.
      const rows = Object.entries(data)
      let changed = rows.length!==seen.size
      for (const [key,revision] of rows) {
        if (revision570({revision})!==seen.get(key)) changed=true
      }
      return changed
    })
  }

  async function versions(key:string):Promise<Version570[]> {
    const rows = await request570('/versions',{key})
    if (!Array.isArray(rows)) throw Error('Не удалось прочитать версии записи')
    return rows.map(version570)
  }

  function restore(key:string,revision:number):Promise<void> {
    return serial(async()=>{ await save('/restore',key,{revision:revision570({revision})}) })
  }

  return {bridge,poll,versions,restore}
}
