'use client'
import {useRef, useState} from 'react'
import {api} from '@/lib/api'

type Availability = Awaited<ReturnType<typeof api.nativeFinancePreview.availability>>

export function ConfirmStore586({storeId, onReady}: {storeId:string; onReady:(value:Availability)=>void}) {
  const field = useRef<HTMLInputElement>(null)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [bound, setBound] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    const input = field.current
    if (!input || lock.current) return
    const code = input.value.trim()
    if (!bound && !/^[A-Za-z0-9_-]{32,128}$/.test(code)) {
      setError('Вставьте код целиком. ID магазина и номер договора не подходят.')
      input.focus()
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    input.value = ''
    try {
      if (!bound) {
        const result = await api.marketplaceAccounts.confirmBinding(storeId, code)
        if (field.current !== input) return
        if (!result || typeof result !== 'object' || !('bound' in result) || result.bound !== true) throw new Error()
        setBound(true)
      }
    } catch {
      if (field.current !== input) return
      lock.current = false
      setBusy(false)
      setError('Привязку не удалось подтвердить. Проверьте магазин и срок действия кода.')
      return
    }
    try {
      const next = await api.nativeFinancePreview.availability(storeId)
      if (field.current !== input) return
      if (next.enabled !== true || next.needsBinding !== false) throw new Error()
      onReady(next)
    } catch {
      if (field.current !== input) return
      lock.current = false
      setBusy(false)
      setError('Магазин подтверждён. Не удалось обновить доступ к XLSX. Повторите без кода.')
    }
  }
  return <div className="my-3">
    <label className="block">Одноразовый код Пульта
      <input ref={field} type="password" autoComplete="off" disabled={busy || bound}
        className="block w-full max-w-sm my-2 px-3 py-2 rounded border border-current bg-transparent"
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void confirm()}}}/>
    </label>
    <button className="decision-tool" type="button" disabled={busy} onClick={confirm}>
      {busy?'Проверяем…':bound?'Обновить доступ к XLSX':'Подтвердить магазин'}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>
}
