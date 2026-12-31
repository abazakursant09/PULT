import json
import pytest
from archive209 import _validate

def test_owner_proof_scoped_and_validated():
    parts=['a'*64,'ozon','shop','2026-09-01/2026-09-30']
    key='owner239:'+json.dumps(parts)
    row=['SKU',None,None,1,1000,700,200,100,0,None,None,0,True,None,None]
    def payload(scope=parts, fields=row):
        proof=['expenses469:v1',*scope,False,[json.dumps(fields)]]
        return json.dumps(['0','10.25','5',json.dumps(proof)])
    assert _validate(key,payload())==tuple(parts[:3])
    for i in range(4):
        other=parts.copy()
        other[i]='foreign'
        with pytest.raises(ValueError):
            _validate(key,payload(other))
    for bad in [row[:-1],row+['extra'],row[:4]+[False]+row[5:]]:
        with pytest.raises(ValueError):
            _validate(key,payload(fields=bad))
