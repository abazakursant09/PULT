'use strict'

// Run from any directory: node frontend/scripts/value544.cjs
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { buildSync } = require('esbuild')
const { chromium, expect } = require('@playwright/test')

const frontend = path.resolve(__dirname, '..')
const output = path.resolve(frontend, '../output/native568-value.png')

async function main() {
  const bundle = buildSync({
    absWorkingDir: frontend, bundle: true, write: false, platform: 'browser', jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    stdin: { loader: 'tsx', resolveDir: frontend, contents: `
      import {createRoot} from 'react-dom/client'
      import {Value539} from './components/stores/Value539'
      const row = {store:'demo',sku:'001',title:'Снижение расходов на доставку',
        status:'model',amount:100000n,detail:'Синтетический пример',action:'Сверьте тариф.'}
      createRoot(document.getElementById('root')).render(<Value539 row={row}/>)
    ` }
  })
  const args = ['--disable-background-networking', '--disable-component-update', '--no-first-run']
  const browser = await chromium.launch({ headless:true, args }).catch(async error => {
    if (!error.message.includes("Executable doesn't exist")) throw error
    return chromium.launch({ headless:true, channel:'msedge', args })
  })
  try {
    const ctx = await browser.newContext({ offline:true, serviceWorkers:'block', locale:'ru-RU',
      viewport:{width:960,height:650}, deviceScaleFactor:1.5 })
    const errors = []
    await ctx.route('**/*', route => { errors.push('Unexpected request'); return route.abort() })
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(e.message))
    await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
      <style>
        *{box-sizing:border-box} body{margin:0;background:#191917;color:#f4f0e8;font:17px/1.5 Arial,sans-serif}
        main{padding:36px} header{color:#d3bc8e;font-size:14px;letter-spacing:1px;margin-bottom:16px}
        details{background:#242320;border:1px solid #504b40;padding:28px;border-radius:12px}
        summary{font-size:24px;font-weight:bold;cursor:pointer} p{margin:12px 0}
        .flex{display:flex;gap:24px;flex-wrap:wrap;margin:24px 0}label{display:grid;gap:7px}
        input{background:#151514;color:inherit;border:1px solid #81745e;padding:10px;font:inherit;border-radius:6px}
        [role=status]{border-left:3px solid #d3bc8e;background:#353128;padding:16px 20px}
        strong{font-size:20px}p:last-child{margin-bottom:0}
      </style><main><header>СИНТЕТИЧЕСКИЙ ПРИМЕР · SKU 001</header><div id="root"></div></main></html>`)
    await page.addScriptTag({ content:bundle.outputFiles[0].text })
    const panel = page.locator('[data-value539]')
    await panel.locator('summary').click()
    const status = panel.getByRole('status')
    const cost = panel.getByLabel('Затраты на внедрение, ₽')
    const rate = panel.getByLabel('Какая часть прироста реализуется, %')
    await expect(panel).toContainText(/1\s*000,00\s*₽/)
    await cost.fill('250')
    await expect(status).toContainText('Укажите обе оценки')
    await rate.fill('60')
    await expect(status.locator('strong')).toContainText('+350,00 ₽')
    await expect(status).toContainText('не менее 25,00%')
    await rate.blur()
    const screenshot = await page.locator('main').screenshot()
    await rate.fill('10')
    await expect(status.locator('strong')).toContainText('−150,00 ₽')
    await expect(status).toContainText('затраты не покрыты')
    await rate.fill('101')
    await expect(status.locator('strong')).toHaveText('Окупаемость не рассчитана')
    await expect(status).toContainText('Введите от 0 до 100%')
    await expect(status).not.toContainText('₽')
    assert.deepEqual(errors, [])
    fs.writeFileSync(output, screenshot)
    console.log('PASS Value539: +350,00 ₽ / 25,00% / −150,00 ₽ / HOLD')
  } finally {
    await browser.close()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
