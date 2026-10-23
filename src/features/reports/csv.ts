export const csvCell = (value: unknown) => {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
};
export const toCSV = (rows: unknown[][]) =>
  '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
