type Row509 = {key:string; scope:string; value:string; rev:number}
const text509 = (x:unknown):x is string => typeof x==='string' && !!x && x.trim()===x

function request509<T>(request:IDBRequest<T>):Promise<T>{
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}

function database509():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('native-finance-509',1)
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('shops')
      req.result.createObjectStore('entries',{keyPath:'key'}).createIndex('scope','scope')
    }
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(Error('Не удалось открыть историю на устройстве'))
  })
}

export function open509(scopes:string[]){
  if(!Array.isArray(scopes)||!Array.from(scopes).every(text509))throw Error('Неверная область магазина')
  const allowed=new Set(scopes)
  let seen=new Map<string,number>()
  let db:IDBDatabase|undefined, active:IDBTransaction|undefined, closed=false
  let queue=Promise.resolve()

  function parse(key:string){
    const match=/^(cost82|owner239|choice148|forecast87):/.exec(key)
    const invalid=Error('Ключ не относится к доступному магазину')
    if(!match)throw invalid
    const raw=key.slice(match[0].length)
    let parts
    try{parts=JSON.parse(raw)}catch{throw invalid}
    if(!Array.isArray(parts)||parts.length!==(match[1]==='cost82'?3:4)||
       !parts.every(text509)||JSON.stringify(parts)!==raw||!allowed.has(parts[0]))throw invalid
    return {scope:parts[0] as string,shop:JSON.stringify(parts.slice(1,3))}
  }

  function check(row:Row509,scope:string,shop:unknown){
    const binding=parse(row.key)
    if(row.scope!==scope||binding.scope!==scope||binding.shop!==shop||
       typeof row.value!=='string'||!Number.isSafeInteger(row.rev)||row.rev<1)
      throw Error('Нарушена привязка или версия записи')
  }

  function run<T>(mode:IDBTransactionMode,work:(shops:IDBObjectStore,entries:IDBObjectStore)=>Promise<()=>T>):Promise<T>{
    const result=queue.then(async()=>{
      if(closed)throw Error('Сеанс завершён')
      db??=await database509()
      if(closed){db.close();throw Error('Сеанс завершён')}
      db.onversionchange=close
      const tx=active=db.transaction(['shops','entries'],mode)
      const done=new Promise<boolean>(resolve=>{
        tx.oncomplete=()=>resolve(true)
        tx.onabort=()=>resolve(false)
      })
      try{
        const publish=await work(tx.objectStore('shops'),tx.objectStore('entries'))
        if(!await done||closed)throw Error('История не обновлена')
        return publish()
      }catch(error){
        try{tx.abort()}catch{/* already finished */}
        throw error
      }finally{active=undefined}
    })
    queue=result.then(()=>{},()=>{})
    return result
  }

  function read():Promise<Record<string,string>>{
    return run('readonly',async(shops,entries)=>{
      const values:Record<string,string>={}, next=new Map<string,number>()
      for(const scope of allowed){
        const shop=await request509(shops.get(scope))
        const rows:Row509[]=await request509(entries.index('scope').getAll(scope))
        for(const row of rows){
          check(row,scope,shop)
          values[row.key]=row.value
          next.set(row.key,row.rev)
        }
      }
      return ()=>{seen=next;return values}
    })
  }

  function put(key:string,value:string):Promise<void>{
    return run('readwrite',async(shops,entries)=>{
      const {scope,shop}=parse(key)
      if(typeof value!=='string')throw Error('Некорректное значение')
      const bound=await request509(shops.get(scope))
      if(bound!==undefined&&bound!==shop)throw Error('Область принадлежит другому магазину')
      const row:Row509|undefined=await request509(entries.get(key))
      if(row)check(row,scope,bound)
      const expected=seen.get(key)??0, rev=row?.rev??0
      if(rev!==expected&&!(rev===expected+1&&row?.value===value))
        throw Error('История изменилась. Обновите данные и повторите.')
      if(row?.value===value)return ()=>{seen.set(key,rev)}
      if(!Number.isSafeInteger(rev+1))throw Error('Неверная версия записи')
      if(bound===undefined)shops.add(shop,scope)
      entries.put({key,value,scope,rev:rev+1})
      return ()=>{seen.set(key,rev+1)}
    })
  }

  function close(){
    closed=true
    seen.clear()
    try{active?.abort()}catch{/* already finished */}
    db?.close()
  }
  return {read,put,close}
}
