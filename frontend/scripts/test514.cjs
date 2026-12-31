// Run: node frontend/scripts/test514.cjs (esbuild + Python Playwright Chromium).
// All browser state belongs to one disposable, offline context.
const {buildSync} = require('esbuild')
const {spawnSync} = require('node:child_process')
const path = require('node:path')

const bundle = buildSync({
  absWorkingDir: path.resolve(__dirname, '..'),
  entryPoints: ['lib/native-finance/history389.ts'],
  bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'history514',
}).outputFiles[0].text

const runner = String.raw`
import json, sys
from playwright.sync_api import sync_playwright

bundle = sys.stdin.buffer.read().decode('utf-8')
origin = 'https://offline514.invalid/'
scope, other = 'a'*64, 'b'*64

def key(s, store, market='ozon'):
    return 'owner239:' + json.dumps([s, market, store, '2026-05-01/2026-05-31'], separators=(',', ':'))

a, b = key(scope, 'one'), key(other, 'two')
old, new, edit = ('["0","120,50","15"]', '["10","120,50","15"]', '["20","120,50","15"]')

def check(ok, message):
    if not ok:
        raise AssertionError(message)

def tab(ctx):
    p = ctx.new_page()
    p.goto(origin)
    p.add_script_tag(content=bundle)
    check(p.evaluate("!('__history369' in window) && !navigator.onLine"), 'Expected native offline mode')
    return p

def restore(p, scopes):
    p.evaluate('(s) => history514.restore389(s)', scopes)

def get(p, k):
    return p.evaluate('k => localStorage.getItem(k)', k)

def save(p, k, v, conflict=False):
    previous = get(p, k)
    result = p.evaluate("""async ([k,v]) => {
        const signals = []
        const listener = e => signals.push(e.detail)
        window.addEventListener('archive389',listener)
        try {
            history514.write389(localStorage,k,v)
            try { await window.flush369() }
            catch (error) { return [false,signals] }
            return [true,signals]
        } finally { window.removeEventListener('archive389',listener) }
    }""", [k,v])
    check(result == [not conflict, [conflict]], 'Unexpected archive result: ' + repr(result))
    check(get(p,k) == (previous if conflict else v), 'Unexpected localStorage after flush')

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, args=['--disable-background-networking'])
    try:
        ctx = browser.new_context(offline=True, service_workers='block')
        ctx.route('**/*', lambda r: r.fulfill(status=200, content_type='text/html', body='<html></html>')
                  if r.request.url == origin else r.abort())
        first, second = tab(ctx), tab(ctx)
        restore(first, [scope])
        save(first, a, old)
        restore(second, [scope])
        save(first, a, new)
        save(second, a, edit, conflict=True)
        check(get(first,a) == new, 'Stale tab overwrote winner')
        print('514 OK: native conflict and rollback')

        save(second, a, edit, conflict=True)
        save(second, a, new)
        save(second, a, new)
        save(first, a, edit)
        save(first, a, old)
        save(second, a, old, conflict=True)
        print('515 OK: exact retry, no extra revision, stale identical value refused')

        first.evaluate('history514.release509()')
        check(first.evaluate("""([k,v]) => {
            try { history514.write389(localStorage,k,v); return false }
            catch { return true }
        }""", [a,new]) and get(first,a)==old, 'Closed session accepted a write')
        second.close()
        first.evaluate('localStorage.clear()')
        restore(first, [scope])
        check(get(first,a)==old, 'Lost committed value on reopen')
        save(first,a,new)
        first.close()
        print('516 OK: release, closed write rejection and reopen')

        isolated = tab(ctx)
        isolated.evaluate('localStorage.clear()')
        restore(isolated, [other])
        check(get(isolated,a) is None, 'Other scope restored')
        save(isolated,b,edit)
        save(isolated,a,old,conflict=True)
        isolated.close()
        print('517 OK: other scope cannot restore or update')

        for forged in (key(scope,'two'), key(scope,'one','ym')):
            p = tab(ctx)
            p.evaluate('localStorage.clear()')
            restore(p,[scope])
            check(get(p,a)==new and get(p,b) is None, 'Incorrect scoped restore')
            save(p,forged,edit,conflict=True)
            p.close()
        p = tab(ctx)
        p.evaluate('localStorage.clear()')
        restore(p,[scope,other])
        check(p.evaluate('Object.fromEntries(Object.entries(localStorage))') == {a:new,b:edit},
              'Unexpected persistent keys or values')
        check(p.evaluate("!('__history369' in window)"), 'Unexpected test binding')
        print('518 OK: store and market binding, fresh-tab persistence')
    finally:
        browser.close()
`
const result = spawnSync('python', ['-B', '-c', runner], {
  input: bundle, stdio: ['pipe','inherit','inherit'], timeout: 90000,
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
