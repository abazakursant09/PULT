import unittest

from tasks.native_finance.sku_report import analyze_sku_reports
from tasks.native_finance.xlsx import ReportError


class AnalysisBoundary(unittest.TestCase):
    def test_duplicate_bad_uploads_do_not_produce_evidence(self):
        for market in ("wb", "ozon", "ym"):
            result = analyze_sku_reports(market, [b"not a workbook"] * 2)
            self.assertEqual((result["files"], result["duplicates"]), (1, 1))
            self.assertEqual(result["movement"]["status"], "missing")
            self.assertIsNone(result["formCheck"])
            self.assertNotIn("not a workbook", str(result))

    def test_file_count_media_type_and_market_are_checked_at_entry(self):
        for docs in ([b""] * 33, ["not bytes"]):
            with self.assertRaises(ReportError):
                analyze_sku_reports("wb", docs)
        with self.assertRaises(ReportError):
            analyze_sku_reports("unknown", [])
