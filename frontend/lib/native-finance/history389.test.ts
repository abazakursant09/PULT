import {restore389,write389,flush389} from './history389'
const key='cost82:["A","ozon","one"]'
const other='cost82:["B","ozon","two"]'
const disk=Object.create({
  setItem(this:Record<string,string>,k:string,v:string){this[k]=v},
  getItem(this:Record<string,string>,k:string){return this[k]??null}
})
const saved:Record<string,string>={[key]:'original',[other]:'foreign'}
const events:boolean[]=[]
const bridge={
 localStorage:disk,
 dispatchEvent(e:CustomEvent<boolean>){events.push(e.detail)},
 async __history369(pair?:[string,string]){
  if(!pair)return {...saved}
  if(pair[1]==='fail')throw Error('storage unavailable')
  saved[pair[0]]=pair[1]
 }
}
async function run(){
 const test=globalThis as unknown as {window?:typeof bridge}
 const previous=test.window
 test.window=bridge
 try{
  await restore389(['A'])
  if(disk[key]!=='original'||disk[other])throw Error('isolation')
  const pending=restore389(['A'])
  write389(disk,key,'latest')
  await pending
  await flush389()
  if(disk[key]!=='latest'||saved[key]!=='latest')throw Error('stale overwrite')
  write389(disk,'unrelated','skip')
  write389(disk,key,'fail')
  let failed=false
  try{await flush389()}catch{failed=true}
  if(!failed||!events.at(-1)||saved.unrelated||disk[key]!=='latest')throw Error('failure not rolled back')
  write389(disk,key,'retry')
  await flush389()
  if(events.at(-1)||String(saved[key])!=='retry')throw Error('retry')
 }finally{if(previous)test.window=previous;else delete test.window}
}
void run()
