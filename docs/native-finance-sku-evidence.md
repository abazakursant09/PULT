# Offline SKU evidence from XLSX

`tasks.native_finance.sku_report.analyze_sku_reports(market, workbooks)`
accepts a bounded list of original XLSX byte strings for `wb`, `ozon`, or
`ym`. It returns an explanation on a declared monetary basis, with a
separate same-period form mismatch for Ozon. It is not registered as an HTTP
route, background job, or feature flag. It performs no file persistence,
marketplace calls, or network access.

- WB chooses from independently tied summary/detail pairs, not from the
  most recent titles in a long summary. A legal-entity name does not bind
  two shop identities. Delivery is reported as a separate matched expense;
  commission already included in the goods figure is not subtracted again.
- Ozon ties realization forms by their document and month. Equal net
  totals do not mask offsetting sale and return differences. An accrual ID
  is not a shipment key unless the source explicitly declares the namespace.
- Yandex Market requires matching store, order and SKU for attributed fees,
  and independent payment references for linked refunds. Repeated or
  unlinked source evidence does not become an inferred amount.

An unconfirmed amount is distinct from a measured zero. Linked amounts are
partial evidence, not the net result of all expenses or a profit calculation.
No live seller data was used in the test fixtures. Real-document acceptance
for the new expense links remains a separate gate.

Run the portable synthetic suite from `backend`:

```text
python -B -m unittest discover -s tests -p "test_native_finance_*.py" -v
```
