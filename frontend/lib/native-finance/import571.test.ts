import {import571} from './import571'

// Exercise open509's actual scope and binding checks with an in-memory read-only driver.
const scope='demo'
const key=(month:number)=>'owner239:'+JSON.stringify([scope,'ozon','one','2026-0'+month])
const rows=[1,2,3,4].map(i=>({scope,key:key(i),value:'local-'+i,rev:1}))
let opened=0, closed=0
const reads:string[]=[]
function request(result:unknown) {
  const req={result,onsuccess:()=>{}}
  queueMicrotask(()=>req.onsuccess())
  return req
}
const database={
  close(){ closed++ },
  transaction(_names:string[],mode:string) {
    if(mode!=='readonly') throw Error('Запись в локальную историю')
    const tx={
      oncomplete:()=>{},onabort:()=>{},abort(){tx.onabort()},
      objectStore:(name:string)=>name==='shops'
        ? {get:()=>request(JSON.stringify(['ozon','one']))}
        : {index:()=>({getAll:(s:string)=>{
            reads.push(s)
            setTimeout(()=>tx.oncomplete(),0)
            return request(rows)
          }})},
    }
    return tx
  },
}

export const tested571=(async()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'indexedDB')
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open:(name:string)=>{
    if(name!=='native-finance-509')throw Error('Чужая база')
    opened++
    return request(database)
  }}})
  try {
    const known=new Set([key(1)])
    const server=new Map([[key(1),'server']])
    const calls:string[]=[]
    const save=async([k,v]:[string,string])=>{
      calls.push(k)
      if(k===key(2))server.set(k,'race')
      if(server.has(k))throw Object.assign(Error('Конфликт'),{status:409})
      if(k===key(3))throw Error('Не сохранено')
      server.set(k,v)
      return {revision:1}
    }
    await import571([],save,known)
    if(opened || calls.length)throw Error('Нет разрешённых магазинов')
    const result=await import571([scope,scope],save,known)
    if(result.imported!==1 || result.skipped!==2 || result.failed!==1 ||
       reads.join()!==scope || closed!==1 || calls.join()!==[key(2),key(3),key(4)].join() ||
       server.get(key(1))!=='server' || server.get(key(2))!=='race' ||
       server.get(key(4))!=='local-4' || !known.has(key(4)) || known.has(key(3)))
      throw Error('Повтор, конфликт или частичный отказ')
    const again=await import571([scope],save,new Set(server.keys()))
    if(again.skipped!==3 || again.failed!==1 || again.imported || calls.slice(3).join()!==key(3))
      throw Error('Повтор после обновления')
    rows[3].scope='foreign'
    const denied=await import571([scope],save,new Set())
    if(!denied.failed || calls.length!==4 || Number(closed)!==3)throw Error('Нарушение привязки')
  } finally {
    if(original)Object.defineProperty(globalThis,'indexedDB',original)
    else Reflect.deleteProperty(globalThis,'indexedDB')
  }
})()
