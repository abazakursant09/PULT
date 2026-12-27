"""Local reviewed export register. Uploads cannot issue or change receipts."""
from dataclasses import dataclass
from hashlib import sha256
import json
import re
from pathlib import Path

from . import period
from .xlsx import ReportError

_DIGEST = re.compile(r"[0-9a-f]{64}")
_STORE = re.compile(r"[1-9][0-9]{0,31}")
_REFERENCE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._:-]{3,119}")
_DATES = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9]{4}-[0-9]{2}-[0-9]{2}")
_FIELDS = {"sha256","market","shop","periods","export_ref","review_ref","source"}


class ProvenanceError(ReportError):
    def __init__(self,reason):
        self.reason = reason
        messages = {
            "export_scope_mismatch":"Подтверждение выгрузки не относится к выбранной площадке или магазину.",
            "export_period_mismatch":"Период подтверждённой выгрузки не совпадает с периодом в исходном XLSX.",
        }
        super().__init__(messages[reason]+" Суммы не рассчитаны.")


@dataclass(frozen=True)
class ReviewedExport:
    digest: str
    market: str
    shop: str
    periods: tuple[str,...]
    export_ref: str
    review_ref: str


class ReviewedExports:
    """Authority is the operator-controlled file, not JSON supplied with an upload."""
    def __init__(self, rows=()):
        self._by_digest = {r.digest:r for r in rows}

    @classmethod
    def from_local_file(cls, path):
        def pairs(items):
            obj = {}
            for key, value in items:
                if key in obj:
                    raise ValueError("Повтор поля локального реестра.")
                obj[key] = value
            return obj

        with Path(path).open("rb") as f:
            data = f.read(524289)
        if len(data)>524288:
            raise ValueError("Локальный реестр слишком большой.")
        payload = json.loads(data,object_pairs_hook=pairs)
        if (not isinstance(payload,dict) or set(payload)!={"version","exports"} or type(payload["version"]) is not int
                or payload["version"]!=1 or not isinstance(payload["exports"],list) or len(payload["exports"])>512):
            raise ValueError("Неизвестный формат локального реестра.")
        rows, seen, exported = [], set(), set()
        for r in payload["exports"]:
            if (not isinstance(r,dict) or set(r)!=_FIELDS or r["market"] not in ("wildberries","ozon","yandex")
                    or r["source"]!="reviewed_cabinet_download"
                    or not all(isinstance(r[k],str) for k in _FIELDS-{"periods"})
                    or not _DIGEST.fullmatch(r["sha256"]) or not _STORE.fullmatch(r["shop"])
                    or any(not _REFERENCE.fullmatch(r[k]) for k in ("export_ref","review_ref"))
                    or r["export_ref"]==r["review_ref"] or not isinstance(r["periods"],list)
                    or not 1<=len(r["periods"])<=2
                    or any(not isinstance(s,str) or not _DATES.fullmatch(s) or period.span(s.replace("/"," — "))!=s
                           for s in r["periods"])
                    or len(set(r["periods"]))!=len(r["periods"])
                    or r["sha256"] in seen or r["export_ref"] in exported):
                raise ValueError("Некорректная или повторная запись локального реестра.")
            spans = tuple(sorted(r["periods"]))
            if len(spans)==2 and spans[0][11:]>=spans[1][:10]:
                raise ValueError("Периоды в локальном реестре пересекаются.")
            seen.add(r["sha256"])
            exported.add(r["export_ref"])
            rows.append(ReviewedExport(r["sha256"],r["market"],r["shop"],spans,r["export_ref"],r["review_ref"]))
        return cls(rows)

    def covers(self, market, shop, periods, digests):
        if not digests or len(set(digests)) != len(digests):
            return False
        # A receipt for one report cannot stand in for all other reports in
        # the same window. Require the exact active set, even for peer shops.
        windows = set(periods)
        expected = {r.digest for r in self._by_digest.values()
                    if (r.market, r.shop) == (market, shop)
                    and windows.intersection(r.periods)}
        if expected != set(digests):
            return False
        covered = set()
        for digest in digests:
            row = self._by_digest.get(digest)
            if not row or (row.market,row.shop) != (market,shop):
                return False
            covered.update(row.periods)
        return sorted(covered) == list(periods)

    def lookup(self, raw, market, shop):
        receipt = self._by_digest.get(sha256(raw).hexdigest())
        if receipt and (receipt.market,receipt.shop)!=(market,shop):
            raise ProvenanceError("export_scope_mismatch")
        return receipt
