from unittest import TestCase

from tasks.native_finance.holding205 import assess


def sample(**changes):
    return dict(sku="007", market="ozon", extra=3, cost=6000, price=10000,
                offer=9000, fee_bps=1000, variable=100, storage=3000,
                profit=None, weekly_profit=None, group=None) | changes


class TestHolding(TestCase):
    def test_equal_volumes_storage_once(self):
        for market in ("wildberries", "ozon", "yandex"):
            result = assess(sample(market=market))
            self.assertEqual(result["delta"], 300)
            for part in ("SKU 007", "60,00 ₽", "57,00 ₽", "сейчас выше на 3,00 ₽", "не гарантия"):
                self.assertIn(part, result["line"])

    def test_one_kopeck_either_side_of_tie(self):
        for delta in (-1, 0, 1):
            result = assess(sample(storage=2700 + delta))
            self.assertEqual(result["delta"], delta)
            if delta == 0:
                self.assertIn("Разницы нет", result["line"])
                self.assertNotIn("выше", result["line"])
            elif delta < 0:
                self.assertIn("позже выше", result["line"])

    def test_round_half_up_per_unit(self):
        # 101 - 51 = 50; 102 - 51 = 51. Rounding the lot would give -2.
        result = assess(sample(offer=101, price=102, fee_bps=5000, cost=0, variable=0, storage=0))
        self.assertEqual(result["delta"], -3)
        self.assertIn("1,50 ₽", result["line"])
        self.assertIn("1,53 ₽", result["line"])

    def test_lesser_loss_is_not_profit(self):
        result = assess(sample(cost=12000))
        self.assertEqual(result["delta"], 300)
        self.assertIn("Оба варианта убыточны", result["line"])

    def test_known_zero_and_upper_rate(self):
        self.assertEqual(assess(sample(fee_bps=0, storage=0))["delta"], -3000)
        self.assertEqual(assess(sample(fee_bps=9999, storage=0))["delta"], 0)

    def test_unknown_or_invalid_does_not_create_delta(self):
        for key in ("cost", "price", "offer", "variable", "storage", "fee_bps", "extra"):
            for value in (None, -1, True, 1.5, "12"):
                with self.subTest(key=key, value=value):
                    self.assertIsNone(assess(sample(**{key: value}))["delta"])
        for patch in ({"extra": 0}, {"fee_bps": 10000}, {"sku": " "}):
            self.assertIsNone(assess(sample(**patch))["delta"])
