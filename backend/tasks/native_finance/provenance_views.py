"""Use reviewed shop evidence in parser-only views of wholly unbound exports."""
from dataclasses import replace
import re

from . import ozon, wb, yandex
from .model import norm, single_header
from .report_preview import _YM_WITHOUT_STORE, _ozon_shop_evidence
from .sku_movement_adapters import _wb_shop_columns

_BLANK = (None,"")
_SHOP_LABEL = re.compile(r"(?:id магазин(?:а|ов)|идентификатор магазин(?:а|ов))(?=[: №]|$)")


def _claimed_in_preamble(sheet,head):
    return any(_SHOP_LABEL.match(norm(v).rsplit("/",1)[-1].strip())
               for _,row in sheet.rows[:head] for v in row.values())


def _column_view(sheet,start,columns,header_label,value,footer,*,cabinet=(),upper=False):
    head = sheet.rows[start][1]
    if len(columns)>1 or any(row.get(c) not in _BLANK for _,row in sheet.rows[start+1:] for c in columns):
        return None  # Any embedded ID belongs to the ordinary validation path.
    col = columns[0] if columns else max((c for _,row in sheet.rows for c in row),default=0)+1
    header = {**head, **{c:"Справочный реквизит кабинета" for c in cabinet},col:header_label}
    out = list(sheet.rows[:start])
    if upper and not columns and start and yandex._upper(sheet,start):
        number, tier = out[-1]
        out[-1] = (number,{**tier,col:yandex._BUSINESS})
    out.append((sheet.rows[start][0],header))
    out.extend((number,row if not any(v not in _BLANK for v in row.values()) or footer(row)
                else {**row,col:value}) for number,row in sheet.rows[start+1:])
    return replace(sheet, rows=tuple(out))


def _wb_view(sheet, shop):
    h=wb._header(sheet,(wb._REPORT,wb._REPORT_TYPE,wb._CONTROL)) or wb._header(sheet,(wb._TYPE,wb._REASON,wb._GOODS,wb._SKU))
    if h is None:
        return None
    start,_=h
    if _claimed_in_preamble(sheet,start):
        return None
    cols=_wb_shop_columns(sheet.rows[start][1])
    return _column_view(sheet,start,[c for c,k in cols if k=="shop"],"ID магазина",shop,lambda row:False,
                        cabinet=[c for c,k in cols if k=="cabinet"])


def _ozon_view(sheet,shop):
    ids,invalid=_ozon_shop_evidence(sheet)
    if ids or invalid:
        return None
    heads = {hit[0] for h in ((ozon._SKU,"Артикул","Название товара"),(ozon._ID,ozon._BOOKED,ozon._GROUP,ozon._KIND))
             if (hit := single_header(sheet,h))}
    if len(heads)!=1:
        return None
    # Known Client ID is a different namespace. It is not a filter and cannot
    # become a shop ID. Keep every unknown note and all financial row numbers.
    head = heads.pop()
    if _claimed_in_preamble(sheet,head):
        return None
    preamble = tuple((n,row) for n,row in sheet.rows[:head] if not re.fullmatch(
        r"client id(?:\s*[:№]\s*|\s+)[1-9][0-9]{0,31}",
        " ".join(norm(v) for _,v in sorted(row.items()) if v not in _BLANK)))
    # Virtual metadata for native projections, not a row written to the XLSX.
    return replace(sheet,reviewed_shop=shop,rows=((0,{1:"ID магазина",2:shop}),*preamble,*sheet.rows[head:]))


def _ym_view(sheet,shop):
    heads = {hit[0] for wanted in _YM_WITHOUT_STORE if (hit := single_header(sheet,wanted))}
    if len(heads)!=1:
        return None
    start = heads.pop()
    if _claimed_in_preamble(sheet,start):
        return None
    header = sheet.rows[start][1]
    stores = [c for c,v in header.items() if norm(v).rsplit("/",1)[-1].strip()==norm(yandex._STORE)]
    amount = next((c for c,v in header.items() if norm(v).rsplit("/",1)[-1].strip() in
                   {norm(yandex._AMOUNT),norm(yandex._COST),norm(yandex._STORAGE)}),None)
    def footer(row):
        rest = [v for c,v in row.items() if c!=amount and v not in _BLANK]
        return amount is not None and len(rest)==1 and norm(rest[0]) in yandex._TOTALS
    return _column_view(sheet,start,stores,yandex._STORE,shop,footer,upper=True)


def reviewed_views(market,sheets,shop):
    build = {"wildberries":_wb_view,"ozon":_ozon_view,"yandex":_ym_view}[market]
    views = tuple(build(s,shop) for s in sheets)
    # Do not silently drop unrecognized sheets or split a mixed native/sidecar export.
    return views if views and all(x is not None for x in views) else None
