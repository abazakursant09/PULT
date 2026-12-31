from test_history203 import financial, read
from test_economy12 import wb_case
from tasks.native_finance.wb66 import project
from tasks.native_finance.xlsx import read_xlsx


def sample(docs):
    return read('wildberries', docs), {raw: read_xlsx(raw) for raw in docs}


def test_latest_wb_period_not_combined():
    docs = financial('wildberries')
    view, books = sample(docs)
    row, = project(view, books)
    assert row['period'] == '2024-02-12/2024-02-18'
    assert row['sku'] == '321' and row['qty'] == 1
    assert row['amount'] == 100000 - 7500 - 1000 - 300
    assert row['sales'] is None and not row['complete']
    assert 'Удержания' in row['missing'] and 'возвраты' in row['detail']
    assert row['refs'] and all('502' in ref and '501' not in ref for ref in row['refs'])
    assert project(*sample(docs[::-1] + [docs[-1]])) == [row]


def test_no_unverified_storage():
    row, = project(*sample(wb_case(True)))
    assert row['amount'] == 100000 - 7500 - 300
    assert 'Хранение' in row['missing']


def test_no_fallback_to_older_or_conflicting_reports():
    docs = financial('wildberries')
    view, books = sample(docs)
    assert project({}, books) == []
    assert project(dict(view, intake=dict(view['intake'], market='ozon')), books) == []
    assert project(view, {raw: books[raw] for raw in docs[:-1]}) == []
    assert project(view, {**books, b'conflict': books[docs[-1]]}) == []
