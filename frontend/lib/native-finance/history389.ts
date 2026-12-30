import {open509} from './local509'
import {create570} from './server570'
export const cloud570=process.env.NEXT_PUBLIC_FINANCE_HISTORY==='1'?create570():undefined
type Disk=Pick<Storage,'setItem'>
let native:ReturnType<typeof open509>|undefined
let generation=0
type Host=Window & {
  __history369?:(entry?:[string,string])=>Promise<unknown>
  flush369?:()=>Promise<void>
}
let queue=Promise.resolve()
const failed=new Set<string>()
const host=()=>typeof window==='undefined'?undefined:window as Host
const allowed=/^(cost82|owner239|choice148|forecast87):/
type Remote = {
  scopes:Set<string>
  confirmed:Map<string,string>
  state:'loading'|'ready'|'failed'
}
let remote:Remote|undefined
function scopeOf(key:string){
  if(!allowed.test(key))return
  const parts=JSON.parse(key.slice(key.indexOf(':')+1))
  if(!Array.isArray(parts)||typeof parts[0]!=='string'||!parts[0])throw Error('Ошибка ключа архива')
  return parts[0] as string
}
function remove(disk:Storage,key:string){
  if(typeof disk.removeItem==='function')disk.removeItem(key)
  else delete disk[key]
}
function clearMirror(w:Host,session:Remote){
  const keys=new Set(Object.keys(w.localStorage))
  for(let i=0;i<w.localStorage.length;i++){
    const key=w.localStorage.key(i)
    if(key)keys.add(key)
  }
  for(const key of keys){
    if(!allowed.test(key))continue
    let scope
    try{scope=scopeOf(key)}catch{continue}
    if(scope && session.scopes.has(scope))remove(w.localStorage,key)
  }
  w.dispatchEvent(new Event('history241'))
}
export async function flush389(){
  await queue
  if(failed.size||remote?.state==='failed')throw Error('Архив не обновлён')
}
export function write389(disk:Disk,key:string,value:string){
  const w=host()
  if(!w||disk!==w.localStorage||!allowed.test(key)){
    disk.setItem(key,value)
    return
  }
  const store=native,session=remote,version=generation
  const save=cloud570?.bridge??w.__history369
  if(session ? session.state==='failed'||typeof save!=='function'||!session.scopes.has(scopeOf(key)!)
    : !store||save!==undefined)throw Error('История недоступна')
  const previous=w.localStorage.getItem(key)
  disk.setItem(key,value)
  queue=queue.then(async()=>{
    try{
      if(session){
        if(session.state!=='ready'||save!==(cloud570?.bridge??w.__history369))throw Error('История недоступна')
        if(await save!([key,value])===false)throw Error('Архив не обновлён')
        session.confirmed.set(key,value)
      }else await store!.put(key,value)
      if(version!==generation)return
      failed.delete(key)
    }
    catch{
      if(version!==generation)return
      failed.add(key)
      if(w.localStorage.getItem(key)===value){
        const rollback=session?session.confirmed.get(key):previous
        if(rollback==null)remove(w.localStorage,key)
        else w.localStorage.setItem(key,rollback)
        w.dispatchEvent(new Event('history241'))
      }
    }
    w.dispatchEvent(new CustomEvent('archive389',{detail:failed.size>0}))
  })
}
export function release509(){
  generation++
  remote=undefined
  const store=native
  native=undefined
  if(store)void queue.then(()=>store.close())
}
export function restore389(scopes:string[]){
  const w=host()
  if(!w)return Promise.resolve()
  release509()
  const version=generation
  const session:Remote|undefined=cloud570||'__history369' in w ?
    {scopes:new Set(scopes.filter(Boolean)),confirmed:new Map(),state:'loading'} : undefined
  remote=session
  if(session)clearMirror(w,session)
  const store=session?undefined:open509(scopes.filter(Boolean))
  native=store
  w.flush369=flush389
  const initial=new Map(Object.entries(w.localStorage).filter(([k])=>allowed.test(k)))
  const restore=queue.then(async()=>{
    if(version!==generation)return
    const saved=session?await (cloud570?.bridge??w.__history369!)():await store!.read()
    if(version!==generation)return
    if(!saved||typeof saved!=='object'||Array.isArray(saved)||
      ![null,Object.prototype].includes(Object.getPrototypeOf(saved)))throw Error('Нет архива')
    const pairs=Object.entries(saved)
    for(const [k,v] of pairs){
      if(!allowed.test(k)||typeof v!=='string')throw Error('Ошибка записи')
    }
    for(const [k,v] of pairs){
      if(typeof v!=='string')throw Error('Ошибка записи')
      if(!scopes.includes(scopeOf(k)!))continue
      if(session){
        session.confirmed.set(k,v)
        failed.delete(k)
      }else if(failed.has(k))continue
      if(w.localStorage.getItem(k)===(initial.get(k)??null))w.localStorage.setItem(k,v)
    }
    if(session){
      for(const key of failed)if(session.scopes.has(scopeOf(key)!))failed.delete(key)
      session.state='ready'
    }
  }).catch(error=>{
    if(session && version===generation){
      session.state='failed'
      session.confirmed.clear()
      clearMirror(w,session)
      w.dispatchEvent(new CustomEvent('archive389',{detail:true}))
    }
    throw error
  })
  queue=restore.catch(()=>{})
  return restore
}
