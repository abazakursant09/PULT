"""Acceptance harness, local static file only. No product settings or server."""
import csv
from pathlib import Path
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

out=Path('output').resolve()
pdf=out/'pdf'
pdf.mkdir(exist_ok=True)
def norm(s):
    return ''.join(s.split()).replace('−','-')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",headless=True,args=["--disable-background-networking"])
    page=browser.new_page(viewport={"width":1180,"height":920},locale="ru-RU",offline=True)
    page.set_default_timeout(5000)
    page.on('pageerror',lambda e: print(e))
    page.goto((out/'cabinet.html').as_uri())
    page.evaluate('document.fonts.ready')
    for idx,(code,pct) in enumerate([('wb','+87,50%'),('ozon','+12,05%'),('ym','+60,00%')]):
        page.locator('nav button').nth(idx).click()
        page.get_by_text(pct,exact=True).first.wait_for()
        page.evaluate('document.fonts.ready')
        page.evaluate("window.scrollTo(0,0)")
        assert page.locator('nav button[aria-pressed=true]').count()==1
        page.screenshot(path=out/(code+'.png'))
        rows=page.locator('article').evaluate_all("els=>els.map(e=>[e.dataset.section,e.querySelector('h3').innerText])")
        print(code, len(rows), 'sections')
        assert len({k for k,t in rows})==len(rows)
        page.add_style_tag(content='html{scroll-behavior:auto!important}')
        for link,key in zip(page.locator('nav[aria-label] button').all(),
                            ['source','pilot-margin-balance','pilot-impact-repeat','pilot-impact-ads','pilot-impact-price','pilot-capital-gap'],strict=True):
            link.click()
            page.locator('[data-section='+key+']').evaluate("e=>{if(Math.abs(e.getBoundingClientRect().top)>2) throw Error(e.dataset.section)}")
        page.evaluate('window.scrollTo(0,0)')
        for tag in ('margin','impact','capital','history'):
            section={'margin':'margin-balance','impact':'impact-ads','capital':'capital-gap'}.get(tag,tag)
            group=page.locator('[data-section=pilot-'+section+']')
            group.screenshot(path=out/(code+'-'+tag+'.png'))
        page.locator('[data-owner=budget]').screenshot(path=out/(code+'-supply.png'))
        page.locator('details summary').first.click()
        assert page.locator('details[open] li').first.is_visible()
        page.set_viewport_size(dict(width=390,height=844))
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=out/(code+'-mobile.png'))
        assert page.evaluate('document.documentElement.scrollWidth<=391')
        page.set_viewport_size(dict(width=1180,height=920))
        with page.expect_download() as dl:
            page.get_by_text('Скачать сверку CSV').click()
        target=out/(code+'.csv')
        dl.value.save_as(target)
        page.evaluate("document.querySelectorAll('details').forEach(el=>el.open=true)")
        report=pdf/(code+'.pdf')
        page.pdf(path=report,format='A4',margin={k:'13mm' for k in ('left','right','top','bottom')},
                 display_header_footer=True,header_template='<span></span>',footer_template='<div style="font-size:9px;margin:auto">Пульт · Синтетика　<span class="pageNumber"></span> / <span class="totalPages"></span></div>')
        text=norm(''.join(p.extract_text() for p in PdfReader(report).pages))
        ui=norm(page.locator('main').inner_text())
        with target.open(encoding='utf-8-sig',newline='') as f:
            table=list(csv.reader(f,delimiter=';'))[1:]
            values=[r[3].lstrip("'") for r in table if r[3]]
        by_line=[norm(t) for t in page.locator('article > div, aside, .l-owner-row').all_inner_texts()]
        compared=0
        for r in table:
            if not any(r[3:6]):
                continue
            items=[norm(v.lstrip("'")) for v in [*r[2:6],*r[10].splitlines()] if v]
            assert any(all(i in line for i in items) for line in by_line), (code,r[:4])
            assert all(i in text for i in items),(code,r[:4],'pdf')
            compared+=1
        print('matched with sources',compared)
        assert compared>=len(values)>50
        print('amounts',len(values),'missing',[(v,norm(v) in ui,norm(v) in text) for v in values if norm(v) not in ui or norm(v) not in text])
        assert pct in values
        assert all(norm(v) in ui and norm(v) in text for v in values)
    browser.close()
