"""One local OS user. No database or server settings from the deployed product."""
from base64 import b64decode
from datetime import datetime
import json
from pathlib import Path
import sqlite3

from .native_intake import (MAX_BYTES, MAX_FILES, MAX_TOTAL_BYTES,
    IntakeReviewError, ReviewedRegistryUnavailable, build_configured_intake_preview)
from .owner_plan import scope
from .pilot_report import fingerprint
from .xlsx import ReportError

MARKETS = ('wildberries', 'ozon', 'yandex')


def summary(view):
    growth = view.get('logisticsGrowth') or {}
    if growth.get('conflict'):
        return []
    rows = [growth['total']] if growth.get('total') else growth.get('rows', [])
    return [{k: row[k] for k in ('label', 'before', 'after')}
            for row in rows if row.get('refs') and row.get('label')]


class Desk:
    def __init__(self, path, registry=None):
        self.path = Path(path)
        self.registry = registry
        self.current = None

    def history(self, action):
        if not self.current:
            return []
        shop, period, digest, entries = self.current
        if not entries or not self.path.exists() and action != 'save':
            return []
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.path)
        try:
            with db:
                db.execute("""CREATE TABLE IF NOT EXISTS ledger (
                    seq INTEGER PRIMARY KEY, shop TEXT NOT NULL, period TEXT NOT NULL,
                    digest TEXT NOT NULL, stamp TEXT NOT NULL, data TEXT NOT NULL)""")
                db.execute('BEGIN IMMEDIATE')
                if action == 'save':
                    last = db.execute('SELECT digest,data FROM ledger WHERE shop=? AND period=? ORDER BY seq DESC LIMIT 1',
                                      (shop,period)).fetchone()
                    if not last or (last[0] != digest and json.loads(last[1]) != entries):
                        db.execute('INSERT INTO ledger(shop,period,digest,stamp,data) VALUES(?,?,?,?,?)',
                            (shop,period,digest,datetime.now().isoformat(timespec='minutes'),json.dumps(entries)))
                        db.execute('DELETE FROM ledger WHERE shop=? AND seq NOT IN '
                                   '(SELECT seq FROM ledger WHERE shop=? ORDER BY seq DESC LIMIT 30)',(shop,shop))
                return [dict(period=p,stamp=t,values=json.loads(data),same=d==digest)
                        for p,t,data,d in db.execute('SELECT period,stamp,data,digest FROM ledger WHERE shop=? ORDER BY seq DESC LIMIT 30',(shop,))]
        finally:
            db.close()

    def calculate(self, market, store, periods, files):
        self.current = None
        if market not in MARKETS:
            raise ReportError('Выберите площадку.')
        view=build_configured_intake_preview(market,store,files,periods,reviewed_path=self.registry)
        docs=view['documentReview']['documents']
        if not docs or any(d['status'] not in ('accepted','duplicate') for d in docs):
            raise ReportError('Не все документы подтверждены.')
        binding=scope(market,store,files,view['intake']['periods'])
        rows=summary(view)
        self.current=(fingerprint([market,store]), ','.join(binding[2]), fingerprint(binding), rows)
        return view

    def handle(self, request):
        try:
            if request.get('op')=='save':
                if self.current is None or request.get('revision') != self.current[2]:
                    return dict(error='Комплект изменился. Повторите расчёт.')
                return dict(history=self.history('save'))
            self.current=None
            if request.get('op')=='clear':
                return {}
            books=request['books']
            if not isinstance(books,list) or not 1<=len(books)<=MAX_FILES:
                raise ReportError('Выберите от одного до двенадцати XLSX.')
            if any(not isinstance(b,str) or len(b)>4*((MAX_BYTES+2)//3) for b in books) or sum(map(len,books))>4*(MAX_TOTAL_BYTES//3+MAX_FILES):
                raise ReportError('Файл больше 10 МБ или весь комплект больше 20 МБ.')
            if request.get('op')=='localComparison' and request['market']=='ozon':
                from .local_accruals import compare
                return dict(comparison=compare([b64decode(b,validate=True) for b in books]))
            view=self.calculate(request['market'],request['store'],request['periods'],
                                [b64decode(b,validate=True) for b in books])
            try:
                past=self.history('read')
            except (OSError,ValueError,sqlite3.Error):
                past=[]
            return dict(view=view,revision=self.current[2],history=past,summary=self.current[3])
        except IntakeReviewError as exc:
            return dict(error=str(exc),review=exc.document_review)
        except ReportError as exc:
            return dict(error=str(exc))
        except ReviewedRegistryUnavailable:
            return dict(error='Реестр выгрузок недоступен. Сверка остановлена.')
        except (OSError,sqlite3.Error):
            return dict(error='Не удалось прочитать или сохранить локальную историю.')
        except Exception:
            self.current=None
            return dict(error='Не удалось разобрать комплект. Проверьте формат исходных файлов и даты.')
