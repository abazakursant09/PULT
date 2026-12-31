import pytest
from tasks.native_finance.returns75 import checked

A='2026-07-01/2026-07-31'
B='2026-08-01/2026-08-31'
ROW=dict(sku='42',period=A,key='original-ref',refund=5000,reverse=1,compensation=None,
         reason=None,refs=['строка 1'],missing=['компенсация'])


def test_duplicate_and_money():
    row,=checked([ROW,dict(ROW)], [A,B])
    assert row['reverse']==1 and row['compensation'] is None and row['reason'] is None
    assert 'original-ref' not in str(row)


@pytest.mark.parametrize('change',[dict(period='2026'),dict(refund=2),dict(reverse=0.0),
                                   dict(reverse=-1),dict(refs=[]),dict(key='')])
def test_do_not_count_conflicts(change):
    with pytest.raises(ValueError):
        checked([ROW,{**ROW,**change}],[A,B])

