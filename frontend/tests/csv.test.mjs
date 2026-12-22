import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeCsvCell, toCsv } from '../src/utils/csv.mjs';
import { exportReportCsv } from '../src/pages/reportsData.mjs';

test('CSV sanitizer preserves ordinary text, empty values, and numeric values', () => {
  assert.equal(sanitizeCsvCell('Router east'), 'Router east');
  assert.equal(sanitizeCsvCell(''), '');
  assert.equal(sanitizeCsvCell(null), '');
  assert.equal(sanitizeCsvCell(undefined), '');
  assert.equal(sanitizeCsvCell(-12.5), '-12.5');
});

test('CSV sanitizer prefixes formula-leading user text', () => {
  for (const formula of ['=1+1', '+SUM(A1:A2)', '-cmd|\' /C calc\'!A0', '@SUM(A1)']) {
    assert.equal(sanitizeCsvCell(formula), `'${formula}`);
  }
});

test('CSV sanitizer catches formula characters after leading whitespace and control characters', () => {
  assert.equal(sanitizeCsvCell('  =1+1'), "'  =1+1");
  assert.equal(sanitizeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(sanitizeCsvCell('\r=1+1'), "\"'\r=1+1\"");
  assert.equal(sanitizeCsvCell('\n@SUM(A1)'), "\"'\n@SUM(A1)\"");
  assert.equal(sanitizeCsvCell('\tordinary text'), "'\tordinary text");
  assert.equal(sanitizeCsvCell('\u00a0=1+1'), "'\u00a0=1+1");
  assert.equal(sanitizeCsvCell('\ufeff=1+1'), "'\ufeff=1+1");
});

test('CSV quoting and escaping remain valid for commas, quotes, carriage returns, and newlines', () => {
  assert.equal(sanitizeCsvCell('edge, one'), '"edge, one"');
  assert.equal(sanitizeCsvCell('a "quoted" label'), '"a ""quoted"" label"');
  assert.equal(sanitizeCsvCell('line one\nline two'), '"line one\nline two"');
  assert.equal(sanitizeCsvCell('first\rsecond'), '"first\rsecond"');
});

test('shared serializer preserves normal CSV output and protects every cell', () => {
  assert.equal(
    toCsv(['Name', 'Count', 'Formula'], [['edge,one', 3, '=1+1'], ['quoted "text"', null, 'plain']]),
    'Name,Count,Formula\n"edge,one",3,\'=1+1\n"quoted ""text""",,plain',
  );
});

test('report CSV uses the shared formula-safe serializer for user-controlled fields', () => {
  const csv = exportReportCsv({
    name: '=Budget', type: 'Inventory', network: '+Office', generatedAt: '2026-12-21T00:00:00.000Z',
    dateRange: 'Last 24 Hours', startTime: '2026-12-20T00:00:00.000Z', endTime: '2026-12-21T00:00:00.000Z',
    hostsSummary: '1', avgRtt: '3.0 ms', availability: 'Not included', coverage: 'Not included',
    successfulCount: 0, noResponseCount: 0, errorCount: 0, scanCount: 0,
    detailsIncluded: true, rows: [{ result: 'response', target: '@device', label: 'edge, "one"' }],
  });
  assert.match(csv, /^'=Budget,Inventory,'\+Office/m);
  assert.match(csv, /'@device/);
  assert.ok(csv.includes('"\'@device · edge, ""one"""'));
});
