from test_center227 import seed227, overview

def test_editor_scope_and_versions(tmp_path):
    versions=set()
    for budget in [250000,300000]:
        path=tmp_path/f'{budget}.sqlite'
        shops=seed227(path,'seller',budget)
        def read():
            return next(s['center227'] for s in overview(str(path),shops,'seller') if 'center227' in s)
        p=read()
        assert p['version']==read()['version']
        versions.add(p['version'])
        assert not overview(str(path),shops,'other')
        data=p['editor']
        assert data['budget']==budget
        assert len(data['needs'][0]['parts'])==3
        assert len(data['rates'])==4
        assert all(o['confirmed'] for n in data['needs'] for o in n['offers'])
        assert data['needs'][0]['offers'][0]['article']=='0002'
    assert len(versions)==2

def test_no_editor_on_conflicting_price(tmp_path):
    path=tmp_path/'conflict.sqlite'
    shops=seed227(path,'seller',conflict=True)
    p=next(s['center227'] for s in overview(str(path),shops,'seller') if 'center227' in s)
    assert 'hold' in p and 'editor' not in p

