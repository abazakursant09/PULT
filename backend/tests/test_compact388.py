from tasks.native_finance.owner_pulse import compact_pair

def test_count_and_common_days():
    original = [
        [1,'Логистика','42',0,-2200,901,'',''],
        [9,'Логистика','42',0,-2200,902,'',''],
        [1,'Сумма реализации','42',1,10000,903,'',''],
        [7,'Сумма реализации','42',2,20000,904,'',''],
        [8,'Сумма реализации','42',1,10000,905,'',''],
        [31,'Сумма реализации','42',1,10000,906,'','']
    ]
    pair = compact_pair([dict(days=d,month=str(d),result=original) for d in (30,31)])
    for p in pair:
        assert p['days']==30
        assert p['result']==[
            [1,'Логистика','42',0,-4400,None,'','',2],
            [1,'Сумма реализации','42',3,30000,None,'','',2],
            [8,'Сумма реализации','42',1,10000,None,'','',1]
        ]
    assert compact_pair([]) is None
