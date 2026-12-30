import {open509} from './local509'

async function denied(p:Promise<unknown>){
  try{await p}catch{return}
  throw Error('Ожидался отказ')
}

export const tested509=(async()=>{
  const scope=crypto.randomUUID(), other=crypto.randomUUID()
  const key=(prefix:string,s=scope,market='ozon',store='one')=>prefix+':'+
    JSON.stringify([s,market,store,...(prefix==='cost82'?[]:['2026-05-01/2026-05-31'])])
  const k=key('cost82'), foreign=key('cost82',other,'ym','two')
  const a=open509([scope]), b=open509([scope]), c=open509([other])
  try{
    await Promise.all([a.read(),b.read()])
    const edits=await Promise.allSettled([a.put(k,'A'),b.put(k,'B')])
    if(edits.filter(x=>x.status==='fulfilled').length!==1)throw Error('Конфликт двух окон')
    const [winner,loser,value]=edits[0].status==='fulfilled'?[a,b,'A'] as const:[b,a,'B'] as const
    await denied(loser.put(k,'C'))
    await loser.put(k,value)
    await loser.put(k,value)
    await winner.put(k,'C')
    await denied(loser.put(k,'D'))
    if((await loser.read())[k]!=='C')throw Error('Потеря записи')
    await loser.put(k,'D')
    await denied(winner.put(k,value))
    await denied(a.put(foreign,'X'))
    await denied(a.put(key('owner239',scope,'ym'),'X'))
    await denied(a.put(key('choice148',scope,'ozon','two'),'X'))
    await denied(a.put(key('unknown'),'X'))
    await denied(a.put(k.replace(':',': '),'X'))
    await denied(a.put(k.replace('cost82','owner239'),'X'))
    for(const prefix of ['owner239','choice148','forecast87'])await a.put(key(prefix),prefix)
    await c.put(foreign,'Z')
    a.close()
    await denied(a.read())
    await denied(a.put(k,'X'))
    const reopened=open509([scope])
    try{
      const rows=await reopened.read()
      if(rows[k]!=='D'||foreign in rows||Object.keys(rows).length!==4)throw Error('Восстановление магазина')
      if(Object.keys(await c.read()).length!==1)throw Error('Чужие данные')
    }finally{reopened.close()}
  }finally{a.close();b.close();c.close()}
})()
