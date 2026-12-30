from test_selfservice import read,reports
from test_funnel_bridge200 import example
from tasks.native_finance.summary_history import history
from tasks.native_finance.owner_pulse import overview

def test_replace_then_reopen(tmp_path):
    p=str(tmp_path/'checks.sqlite')
    store=('owner','demo','ozon','7100')
    shops=[('demo','Demo','ozon','7100')]
    full=example('ozon')
    plain,_=reports('ozon')
    for files,expected in [(full,'ok'),(plain,'hold'),(full[::-1],'ok')]:
        view=read('ozon',files)
        history(p,store,view,files)
        row,=overview(p,shops,'owner')
        assert row['insights']['funnel']==view['insights']['funnel']
        assert row['insights']['funnel']['status']==expected
        assert overview(p,shops,'other')==[]
        assert row['count']==1

