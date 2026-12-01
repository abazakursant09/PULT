import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import React from 'react'

const flags = vi.hoisted(() => ({ billing: false }))
vi.mock('@/lib/featureFlags', () => ({ FLAGS: flags }))

import OfferPage, { metadata } from '@/app/offer/page'
import { isRouteUnavailable } from '@/lib/routePolicy'

afterEach(() => { flags.billing = false })

describe('free pilot at the existing offer URL', () => {
  it('states that there is no payment and leaves existing document links usable', () => {
    const { container } = render(<OfferPage />)
    expect(screen.getByRole('heading', { name: 'Платные тарифы пока недоступны' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Пользовательское соглашение' })).toHaveAttribute('href', '/agreement')
    expect(screen.getByRole('link', { name: 'Политика конфиденциальности' })).toHaveAttribute('href', '/privacy')
    expect(container.textContent).not.toContain('ИП [ФИО]')
    expect(container.textContent).not.toContain('Акцептом')
    expect(metadata.title).toBe('Бесплатный тест — Бизнес-Пульт')
    for (const pathname of ['/offer', '/agreement', '/privacy', '/terms']) {
      expect(isRouteUnavailable(pathname,{ billing:false,growthContour:false })).toBe(false)
    }
    for (const pathname of ['/checkout', '/dashboard/billing', '/payment/result']) {
      expect(isRouteUnavailable(pathname,{ billing:false,growthContour:false })).toBe(true)
    }
  })

  it('does not alter the legacy paid view when billing is explicitly enabled', () => {
    flags.billing = true
    const { container } = render(<OfferPage />)
    expect(container.textContent).toContain('Акцептом настоящей оферты')
    expect(screen.queryByRole('heading', { name: 'Платные тарифы пока недоступны' })).toBeNull()
  })
})
