// Offline cross-language regression. Run with Node 22.15+ and test Python.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';

registerHooks({resolve(specifier, context, next) {
  if (context.parentURL?.includes('/lib/native-finance/') && /^\.\/[-\w]+$/.test(specifier)) {
    return next(`${specifier}.ts`, context);
  }
  return next(specifier, context);
}});

const {previewSections, financePreviewCsv} = await import('../lib/native-finance/reconciliation-csv.ts');
const backend = fileURLToPath(new URL('../../backend/', import.meta.url));
const python = process.env.PULT_TEST_PYTHON || 'python';
const results = JSON.parse(execFileSync(python, ['-B', 'tests/test_native_finance_reviewed_registry.py'], {
  cwd: backend, env: {...process.env, PYTHONPATH: backend}, encoding: 'utf8',
}));

function parseCsv(table) {
  assert.equal(table[0], '\uFEFF');
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i=1; i<table.length; i++) {
    const ch = table[i];
    if (ch === '"') {
      if (quoted && table[i+1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (ch === ';' || ch === '\n')) {
      row.push(field);
      field = '';
      if (ch === '\n') { rows.push(row); row = []; }
    } else if (quoted || ch !== '\r') field += ch;
  }
  assert(!quoted && !row.length && !field);
  return rows;
}
const undoFormulaGuard = value => value.replace(/^'(?=[\s\u0000-\u001f]*[=+\-@＝＋－＠]|[\t\r\n])/, '');

for (const [market, result] of Object.entries(results)) {
  const sections = previewSections(result);
  const table = parseCsv(financePreviewCsv(result));
  let compared = 0;
  for (const section of sections) {
    const rows = table.filter(row => row[0] === section.title);
    assert.equal(rows[0][11], section.action ?? '', `${market}: action for ${section.key}`);
    assert.equal(rows.length, section.lines.length+1);
    section.lines.forEach((line, i) => {
      const row = rows[i+1];
      assert.equal(undoFormulaGuard(row[3]), line.amount);
      assert.equal(undoFormulaGuard(row[4]), line.seller ?? '');
      assert.equal(undoFormulaGuard(row[5]), line.market ?? '');
      assert.equal(row[10], line.refs.join('\n'));
      compared++;
    });
  }
  assert(compared > 0);
  const delivery = sections.find(s => s.key === 'logistics').lines.map(l => l.amount);
  if (market === 'wb') {
    assert(delivery.some(a => /\+35,00/.test(a)), 'expected WB delivery change');
    assert(sections.find(s => s.key === 'promo').lines.some(l => l.seller?.includes('8,23')),
      'expected WB seller-funded cashback from reviewed XLSX');
  }
  if (market === 'ozon') assert(delivery.some(a => /\+10,00/.test(a)), 'expected Ozon delivery change');
  if (market === 'ym') {
    const subtotals = sections.find(s => s.key === 'promo').lines.filter(l => l.label.startsWith('Итого по компенсациям ЯМ'));
    assert(subtotals.some(l => l.amount.includes('100,38') && l.refs.length === 2), 'expected YM net compensation with two sources');
  }
  console.log(`${market}: ${compared} card/CSV lines match, including source references and section actions`);
}
