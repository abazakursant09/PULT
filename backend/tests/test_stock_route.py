from test_supply_route import setup_demo, router


def test_history_requires_consent_and_store_access(tmp_path,monkeypatch):
    client,bundles,access,_,_=setup_demo(tmp_path,monkeypatch)
    monkeypatch.setattr(router.settings,'native_finance_history_path',str(tmp_path/'history.sqlite'))
    m,_,books,periods,_=bundles[0]
    endpoint=f'/api/native-finance/stores/{m}/preview'
    def submit(save):
        response=client.post(endpoint,params={'periods':periods,**({'saveSummary':'1'} if save else {})},
            files=[('files',(f'sample-{i}.xlsx',b,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))
                   for i,b in enumerate(books)])
        assert response.status_code==200
        return response.json()
    assert 'history' not in submit(False)
    assert client.get(endpoint).json()['history']==[]
    saved=submit(True)['history']
    assert len(saved)==1 and 'sample-' not in str(saved)
    assert client.get(endpoint).json()['history']==saved
    assert submit(True)['history']==saved
    access.pop(m)
    assert client.get(endpoint).status_code==404
