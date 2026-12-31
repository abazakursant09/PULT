// Run from the repository root: node frontend/scripts/check586.cjs
// NODE_PATH may point to a separate frontend dependency tree.
const assert = require('node:assert/strict')
const path = require('node:path')
const { JSDOM } = require('jsdom')
const { buildSync } = require('esbuild')
const root = path.resolve(__dirname, '..')
const dom = new JSDOM('<div id="app"></div>', { url: 'http://127.0.0.1/' })
const { window } = dom
Object.assign(globalThis, { window, document: window.document, HTMLElement: window.HTMLElement,
  localStorage: window.localStorage, CustomEvent: window.CustomEvent, Event: window.Event })
globalThis.fetch = window.fetch = () => { throw Error('Offline test') }
process.env.NODE_ENV = 'production'
const React = require('react')
const { createRoot } = require('react-dom/client')
const { flushSync } = require('react-dom')
const bundle = buildSync({
  stdin: { resolveDir: root, contents: `
    export { empty586 } from './lib/native-finance/empty586'
    export { decisions62 } from './lib/native-finance/decisions62'
    export { Seller62 } from './components/stores/Seller62'
    export { digest } from './lib/native-finance/home236'
  ` },
  nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_FINANCE_HISTORY': '"0"' },
  external: ['react','react-dom'], platform: 'node', format: 'cjs',
  bundle: true, write: false, jsx: 'automatic', tsconfig: path.join(root, 'tsconfig.json')
})
const box = { exports: {} }
new Function('module','exports','require',bundle.outputFiles[0].text)(box,box.exports,require)
const { Seller62, digest, empty586, decisions62 } = box.exports
const periods = ['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
const shops = ['ozon','wildberries','yandex'].map(market => ({
  id: 'shop-' + market, market, label: market, costScope: 'owner-A', revision: 'v1',
  periods, count: 2, lines: [], suggestions: {}, native81: periods.map(period => ({
    period, sku: '001', name: null, pack: null, barcode: null, qty: 10, stock: 2,
    sales: 12000, commission: 1000, logistics: 1000, ads: 0, storage: 0, refunds: 0,
    other: 0, net: 10000, missing: [], refs: [market+' '+period+' строка 5']
  }))
}))
const targets = [
  139,118,106,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,
  50,51,52,47,38,39,40,41,1,13,19,22,17,18,24,25,2,7,8,30,29,16,27,34,5,10,15,3,4
]
assert.equal(new Set(targets).size, 50)
const values = Object.fromEntries(shops.map(s => [s.id, []]))
const summary = digest(shops,values,null)
const sections = decisions62({shops,entries:[],goal:null,snapshot:null},window.localStorage)
const app = document.getElementById('app')
const rootView = createRoot(app)
const hints = new Set()
let cards = 0, visible = 0
try {
  flushSync(() => rootView.render(React.createElement(Seller62,{summary,values,snapshot:null})))
  for (const id of targets) {
    const select = app.querySelector('select[aria-label="Подробный разбор"]')
    assert(select?.querySelector('option[value="'+id+'"]'), 'Missing option '+id)
    flushSync(() => {
      select.value = String(id)
      select.dispatchEvent(new window.Event('change',{bubbles:true}))
    })
    const panel = app.querySelector('[data-money62]')
    const title = sections[id].name
    assert.equal(panel.querySelector('h2').textContent.trim(), title, String(id))
    const hint = empty586(id)
    assert.match(hint, /^[^.!?]+\. (Добавьте|Загрузите|Укажите|Сохраните|Сверьте|Свяжите|Проверьте|Введите|Сопоставьте) .+\.$/u, title)
    assert(!hints.has(hint), 'Duplicate hint '+id)
    hints.add(hint)
    const card = panel.querySelector('[data-detail62]')
    const shown = panel.textContent.includes(hint)
    if (card) {
      assert(card.textContent.trim(), title)
      cards++
    } else {
      assert(shown, 'Hint not rendered: '+id)
      visible++
    }
    console.log(id, title, card ? 'card' : 'visible', hint)
  }
  for (const id of [-1,0,49,150,NaN]) assert.equal(empty586(id),'')
  console.log({checked:hints.size,cards,visible,moduleOnly:targets.length-cards-visible})
} finally {
  flushSync(() => rootView.unmount())
  window.close()
}
