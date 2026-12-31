import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import pytest
from test_owner_portfolio import case, reviewed_portfolio
from tasks.native_finance.pilot_report import reports, record, fingerprint

ALIASES = dict(wildberries='wb',ozon='ozon',yandex='ym')


def inputs(path):
    import test_pilot_margin, test_pilot_impact, test_pilot_capital
    bundles,snapshots,funds=case(path)
    extras={key:dict(owner=funds["owner"],binding=fingerprint(snap["scope"]),
            margin=test_pilot_margin.demo(ALIASES[key[0]]),
            impact=test_pilot_impact.demo(ALIASES[key[0]]),
            capital=test_pilot_capital.demo(ALIASES[key[0]])) for key,snap in snapshots.items()}
    for (market,store),extra in extras.items():
        extra['capital']['daily']={'A':dict(verified=True, start="2026-06-01",
            units={"wildberries":[1,1,1,1,1,1,1],"ozon":[0,1,1,2,1,1,1],"yandex":[2,1,0,1,0,2,1]}[market],
            source="Синтетика · профиль спроса по дням")}
    return bundles,snapshots,funds,extras


def test_daily_demand(tmp_path):
    b,s,f,x=inputs(tmp_path)
    db=sqlite3.connect(':memory:')
    def estimate():
        return [r['lines'][0]['amount'] for r in reports(db,b,s,f,x)['ozon']['pilotSections']
                if r['key']=='pilot-capital-depletion']
    assert estimate()==['Закончится 03.06.2026']
    x['ozon','7100']['capital']['daily']['A']['units'][0]=1
    assert not estimate()
    db.close()


@pytest.mark.parametrize('i',[0,1,2])
def test_revision(tmp_path,i):
    b,s,f=case(tmp_path)
    market,store,*_=b[i]
    binding=s[market,store]['scope']
    v=reviewed_portfolio(b,s,f)[market]
    growth=v['logisticsGrowth']
    line=growth.get('total') or growth['rows'][0]
    growth['rows']=[line]
    db=sqlite3.connect(tmp_path/'versions.sqlite')
    line["after"]="100,00 ₽"
    assert record(db,"A",binding,v)
    db.close()
    db=sqlite3.connect(tmp_path/'versions.sqlite')
    assert "Повтор" in record(db,"A",binding,v)[0]["lines"][0]["detail"]
    assert db.execute('select count(*) from changes').fetchone()==(1,)
    line["after"]="99,99 ₽"
    with pytest.raises(ValueError):
        record(db,"A",binding,v)
    changed=(*binding[:3],("updated",))
    assert record(db,"A",changed,v)[0]["lines"][0]["amount"]=="-0,01 ₽"
    assert not record(db,"B",changed,v)[0]["lines"][0]["amount"]
    db.close()


def test_extra_scope(tmp_path):
    b,s,f,x=inputs(tmp_path)
    db=sqlite3.connect(':memory:')
    original=reports(db,b,s,f,x)
    x["ozon","7100"]["owner"]="other"
    new=reports(db,b,s,f,x)
    assert sum(i["key"].endswith("-missing") for i in new["ozon"]["pilotSections"])==3
    for m in ['wildberries','yandex']:
        assert original[m]['pilotSections'][1:]==new[m]['pilotSections'][1:]
    db.close()


@pytest.mark.parametrize("bad",["market","margin","hash","period","duplicate"])
def test_operator_binding(tmp_path,bad):
    b,s,f,x=inputs(tmp_path)
    db=sqlite3.connect(':memory:')
    e=x['ozon','7100']
    if bad=="market":
        e['capital']['market']='wb'
    if bad=="margin":
        e['capital']['terms']['A']['margin']+=1
    if bad=="hash":
        e['binding']='unrelated'
    if bad=="period":
        e['binding']=fingerprint((*s["ozon","7100"]["scope"][:2],("2026-03",),()))
    if bad=="duplicate":
        b[1][2].append(b[1][2][0])
    sections=reports(db,b,s,f,x)["ozon"]["pilotSections"]
    failed={r["key"] for r in sections if r["key"].endswith("-missing")}
    if bad=="duplicate":
        assert not failed
    elif bad in ("period","hash"):
        assert len(failed)==3
    else:
        assert failed=={"pilot-capital-missing"}
    db.close()


if __name__=="__main__":
    with TemporaryDirectory() as tmp:
        db=sqlite3.connect(':memory:')
        print(json.dumps({ALIASES[k]:v for k,v in reports(db,*inputs(Path(tmp))).items()},default=str))
        db.close()
