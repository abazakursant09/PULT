import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Shop82 } from '@/lib/native-finance/economy82'
import { clearSession, getUser, setUser } from '@/lib/session'
import { key239 } from '@/lib/native-finance/pilot239'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  Reflect.deleteProperty(window, 'flush369')
})

it('restores only the signed-in owner’s expenses across A → B → A and a fresh login', async () => {
  vi.stubEnv('NEXT_PUBLIC_FINANCE_HISTORY', '1')
  const history = await import('@/lib/native-finance/history389')
  const { Profit239 } = await import('@/components/stores/Profit239')
  expect(history.cloud570).toBeDefined()

  // Same store and period; only the authenticated scope distinguishes these keys.
  const shop = (id: string) => ({
    market: 'ozon', id: 'synthetic', label: 'Учебный магазин', costScope: id.repeat(64),
    periods: ['2026-08-01/2026-08-31', '2026-09-01/2026-09-30'],
  } as Shop82)
  const a = shop('a'), b = shop('b')
  const records = new Map<string, {value: string; revision: number}>()
  let active: Shop82 | undefined
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('/api/finance-history')
    expect(init.credentials).toBe('include')
    expect(init.cache).toBe('no-store')
    if (!active) return new Response(null, {status: 401})
    const key = key239(active)
    const row = records.get(key)
    if (init.method === 'GET') return Response.json(row ? {[key]: row} : {})
    const body = JSON.parse(String(init.body))
    expect(body.key).toBe(key)
    expect(body.expected).toBe(row?.revision ?? 0)
    const revision = body.expected + 1
    records.set(key, {value: body.value, revision})
    return Response.json({revision})
  })

  async function login(owner: Shop82, amount = '') {
    active = owner
    setUser({id: owner.costScope})
    await history.restore389([owner.costScope!])
    const view = render(<Profit239 shop={owner} />)
    expect(screen.getByLabelText('Прочие')).toHaveValue(amount)
    expect(Object.keys(localStorage).filter(k => k.startsWith('owner239:')))
      .toEqual(amount ? [key239(owner)] : [])
    return () => {
      view.unmount()
      history.release509()
      active = undefined
      clearSession()
      expect(getUser()).toBeNull()
      expect(localStorage.getItem(key239(a))).toBeNull()
      expect(localStorage.getItem(key239(b))).toBeNull()
    }
  }

  async function save(amount: string) {
    for (const [label, value] of [['Налоги', '100'], ['Постоянные', '200'], ['Прочие', amount]]) {
      fireEvent.change(screen.getByLabelText(label), {target: {value}})
    }
    fireEvent.click(screen.getByRole('button', {name: 'Пересчитать прибыль'}))
    await screen.findByText('Сохранено для этого магазина и периода.')
  }

  const leaveA = await login(a)
  await save('301')
  leaveA()
  const leaveB = await login(b)
  await save('802')
  leaveB()
  const backA = await login(a, '301')
  await save('303')
  backA()
  const backB = await login(b, '802')
  backB()
  const againA = await login(a, '303')
  againA()
  expect(records.get(key239(a))?.revision).toBe(2)
  expect(records.get(key239(b))?.revision).toBe(1)
})
