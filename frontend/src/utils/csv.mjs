const FORMULA_PREFIX = /^[\s\u0000-\u001f\u007f\ufeff]*[=+\-@]/u;
const LEADING_CONTROL = /^[\u0000-\u001f\u007f]/u;

/** CSV-escape a cell and neutralize common spreadsheet formula prefixes in text. */
export function sanitizeCsvCell(value) {
  const isUserText = typeof value === 'string';
  let text = value === null || value === undefined ? '' : String(value);

  // Prefix dangerous text before CSV quoting. Quoting alone does not stop spreadsheet formulas.
  if (isUserText && (FORMULA_PREFIX.test(text) || LEADING_CONTROL.test(text))) text = `'${text}`;

  if (/[",\r\n]/u.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function toCsv(headers, rows) {
  return [headers.map(sanitizeCsvCell).join(','), ...rows.map((row) => row.map(sanitizeCsvCell).join(','))].join('\n');
}
