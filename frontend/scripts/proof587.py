"""Offline proof: run python -B frontend/scripts/proof587.py with project PYTHONPATH and NODE_PATH."""
import json
import sqlite3
from contextlib import closing
import subprocess
from hashlib import sha256
from pathlib import Path

import test_wb81 as wb
import test_ozon81 as oz
import test_ym73 as ym
from tasks.native_finance.native_intake import build_configured_intake_preview
from tasks.native_finance import owner_pulse


def main():
    assert __debug__, "Assertions required"
    out = Path(__file__).resolve().parents[2] / 'output' / 'proof587'
    out.mkdir(parents=True, exist_ok=True)
    # Independent signed ledger of the latest XLSX window, in kopecks.
    # WB: sales less the difference to the seller transfer, not both as income.
    # YM: payments plus compensation, NOT also the order's sale price.
    samples = [
        ('wildberries', wb.full81(), '321', 1, 32017,
         dict(sales=120000, transfer_difference=-20000, delivery=-7500, storage=-1000,
              handling=-300, fines=0, promotion=-9800)),
        ('ozon', [oz._month('09','30',500), oz._month('10','31',600)], '42', 5, 5509,
         dict(sales=60000, commission=-3000, delivery=-4000, promotion=-1000)),
        ('yandex', ym.full73(), 'test-sku', 2, 501,
         dict(payment=8900, compensation=400, reversal=-100, delivery=-7000, placement=-500)),
    ]
    cases, ledger = [], {}
    def add(market, files, unit):
        store = '910703' if market == 'yandex' else '7100'
        view = build_configured_intake_preview(market, store, files, 'auto', reviewed_path=None)
        periods = view['intake']['periods']
        assert len(periods)==2 and view['intake']['files']==len(files)
        assert all(d['status']=='accepted' for d in view['documentReview']['documents'])
        with closing(sqlite3.connect(':memory:')) as db:
            owner_pulse.store(db, market, sha256(b''.join(files)).hexdigest(),
                              dict(periods=periods), view, market=market)
            shop = owner_pulse.digest(db, market)
        shop.update(id='proof-'+market, label=market, market=market,
                    costScope=sha256(market.encode()).hexdigest())
        cases.append(dict(shop=shop, unit=unit, extra=37, expenses=['1.23','2.34','0.56']))
        row, = [r for r in shop['native81'] if r['period']==periods[1]]
        assert row['refs']
        return row

    for market, files, sku, qty, unit, articles in samples:
        row = add(market,files,unit)
        net = sum(articles.values())
        assert row['sku']==sku and row['net']==net and row['logistics']==-articles['delivery']
        if market=='yandex':
            item, = cases[-1]['shop']['items66']
            assert item['complete'] and item['qty']==qty and item['sales']==9200 and item['amount']==net
        else:
            assert row['qty']==qty and row['sales']==articles['sales'] and row['ads']==-articles['promotion']
        if market=='ozon':
            assert row['commission']==3000 and row['noReturn82']
        contribution = net - qty*unit - qty*37
        ledger[market] = dict(period=row['period'],sku=sku,articles=articles,net=net,qty=qty,
                              unit=unit,cogs=qty*unit,extra=qty*37,contribution=contribution,
                              tax=123,fixed=234,other=56,owner=contribution-123-234-56)
    add('ozon',oz.full81(),5509)  # return without proven original cost
    add('yandex',ym._case(sold='1'),501)  # order amount no longer reconciles
    run = subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],input=json.dumps(cases),
                         encoding='utf8',stdout=subprocess.PIPE,check=True)
    results = json.loads(run.stdout)
    assert len(results)==len(cases)
    for (market, ref), result in zip(ledger.items(),results[:3],strict=True):
        print(market,ref,result['complete'],flush=True)
        for mode, rows in result.items():
            expected = [ref['contribution'],ref['contribution'],ref['owner']]
            if mode=='noCost':
                expected=[None]*3
            elif mode!='complete':
                expected[2]=None
            for row, amount in zip(rows,expected,strict=True):
                assert (row['status'],row['amount']) == (('hold',None) if amount is None else
                                                        ('fact',str(amount))), (market,mode,row,amount)
    for result in results[3:]:
        owner=result['complete'][2]
        assert owner['status']=='hold' and owner['amount'] is None, owner
    (out/'verified.json').write_text(json.dumps(dict(kopecks=ledger,checks=results),
                                                 ensure_ascii=False,indent=2),encoding='utf8')
    print('PASS: 3 exact ledgers, 9 missing/stale input checks, 2 incomplete XLSX sets')


if __name__=='__main__':
    main()
