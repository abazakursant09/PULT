import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import StoreImportPage from '@/app/dashboard/stores/[storeId]/import/page'
import { api, type ImportPreviewResponse } from '@/lib/api'

afterEach(() => { vi.restoreAllMocks() })

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

const button = (name: string) => screen.getByRole('button', { name })

it.each(['preview', 'done'])('keeps CSV %s through binding and locks switching during CSV requests', async stage => {
  const store = { id: 'st-1', label: 'Test', marketplace: 'wildberries', status: 'active' }
  vi.spyOn(api.marketplaceStores, 'imports').mockResolvedValue({ store, items: [], total: 0 } as never)
  vi.spyOn(api.csvImport, 'history').mockResolvedValue([])
  const upload = deferred<ImportPreviewResponse>()
  const save = deferred<Awaited<ReturnType<typeof api.csvImport.confirm>>>()
  vi.spyOn(api.csvImport, 'upload').mockReturnValue(upload.promise)
  vi.spyOn(api.csvImport, 'confirm').mockReturnValue(save.promise)
  const availability = vi.spyOn(api.nativeFinancePreview, 'availability')
    .mockResolvedValueOnce({ enabled: true, needsBinding: true })
    .mockResolvedValue({ enabled: true, needsBinding: false })
  if (stage === 'preview') availability.mockRejectedValueOnce(new Error('offline'))
  const bind = vi.spyOn(api.marketplaceAccounts, 'confirmBinding').mockResolvedValue({ bound: true })
  const { container } = render(<StoreImportPage />)
  fireEvent.click(await screen.findByText('Импорт CSV', { selector: 'button' }, { timeout: 4000 }))
  const xlsx = button('Сверка XLSX')
  fireEvent.change(container.querySelector('#csv-import input[type=file]')!, {
    target: { files: [new File(['a,b\n1,2'], 'test.csv', { type: 'text/csv' })] },
  })
  fireEvent.click(button('Проверить файл'))
  expect(xlsx).toBeDisabled()
  await act(async () => upload.resolve({
    import_id: 'imp-1', marketplace: 'wildberries', import_type: 'finance',
    total_rows: 1, valid_rows: 1, skipped_rows: 0, new_products: 0, updates: 1,
    conflicts: 0, unassigned: 0, rows_to_replace: 0, headers: [], mapped_columns: {},
    unmapped_required: [], preview_rows: [], warnings: [], errors: [], file_hash: 'h',
    duplicate_import_id: null, duplicate_date: null,
  }))
  const submit = screen.getByRole('button', { name: /Импортировать 1 строк/ })
  if (stage === 'done') {
    fireEvent.click(submit)
    expect(xlsx).toBeDisabled()
    await act(async () => save.resolve({ import_id: 'imp-1', imported_count: 1, skipped_count: 0 }))
    expect(screen.getByText('Импорт завершён')).toBeVisible()
  }
  expect(xlsx).toBeEnabled()
  fireEvent.click(xlsx)
  fireEvent.change(screen.getByLabelText(/Одноразовый код Пульта/), { target: { value: 'x'.repeat(32) } })
  fireEvent.click(button('Подтвердить магазин'))
  if (stage === 'preview') {
    fireEvent.click(await screen.findByRole('button', { name: 'Обновить доступ к XLSX' }))
  }
  await waitFor(() => expect(container.querySelector('#xlsx-preview input[type=file]')).toBeInTheDocument())
  expect(bind).toHaveBeenCalledTimes(1)
  fireEvent.click(button('Импорт CSV'))
  if (stage === 'preview') expect(submit).toBeVisible()
  else expect(screen.getByText('Импорт завершён')).toBeVisible()
})
