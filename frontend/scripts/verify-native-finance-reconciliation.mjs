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
const {ownerReview} = await import('../lib/native-finance/owner-review.ts');
const {supplySections} = await import('../lib/native-finance/owner-plan.ts');
const backend = fileURLToPath(new URL('../../backend/', import.meta.url));
const python = process.env.PULT_TEST_PYTHON || 'python';
const joint=JSON.parse(execFileSync(python,['-B','tests/test_owner_portfolio.py'],{
  cwd:backend,env:{...process.env,PYTHONPATH:backend},encoding:'utf8'
}))
for (const x of Object.values(joint)){
  const sections=supplySections(x)
  assert.equal(sections.length,4)
  assert.equal(sections[0].lines[0].amount,'Под риском 1 шт.')
  const csv=parseCsv(financePreviewCsv(x))
  for(const s of sections){
    const extracted=csv.filter(r=>r[0]===s.title)
    assert.equal(extracted.length,s.lines.length+1)
    assert.equal(extracted[0][9],s.note)
    assert.equal(extracted[0][11],s.action)
    s.lines.forEach((l,i)=>{
      assert.equal(extracted[i+1][3],l.amount)
      assert.equal(extracted[i+1][9],l.detail)
      assert.equal(extracted[i+1][10],l.refs.join('\n'))
    })
  }
  for(const field of ['budget','effect']){
    const bad=structuredClone(x)
    bad.ownerPlan[field]=String(Number(bad.ownerPlan[field])+1)
    assert.equal(supplySections(bad)[0].key,'owner-hold')
    assert(!financePreviewCsv(bad).includes('Везти 4 шт.'))
  }
  assert.equal(supplySections({...x,ownerPlan:undefined})[0].key,'owner-hold')
}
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
  const expected={wb:['+87,50%','7,50 ₽'],ozon:['+12,05%','9,30 ₽'],ym:['+60,00%','8,00 ₽']}[market]
  const line=ownerReview(result).find(s=>s.key==='owner-logistics').lines[0]
  assert.equal(line.amount,expected[0])
  assert(line.detail.includes(expected[1]))
  assert(line.detail.includes('нельзя без количества'))
  for(const status of ['hold','checked']){
    const blocked=structuredClone(result)
    blocked.documentReview.documents[0].status=status
    assert.deepEqual(ownerReview(blocked),[])
    assert(!financePreviewCsv(blocked).includes('Как изменились расходы на доставку'))
  }
  const conflict=structuredClone(result)
  conflict.logisticsGrowth.conflict={period:'test',refs:[],action:'test'}
  assert(!ownerReview(conflict).some(s=>s.key==='owner-logistics'))
  const zero=structuredClone(result)
  zero.logisticsGrowth.rows[0].before='0,00 ₽'
  if(zero.logisticsGrowth.total){
    assert.equal(ownerReview(zero).find(s=>s.key==='owner-logistics').lines[0].amount,expected[0])
    zero.logisticsGrowth.total.before='0,00 ₽'
  }
  assert(!ownerReview(zero).some(s=>s.key==='owner-logistics'))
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
