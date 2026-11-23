export async function createExcelBuffer(
  rows: (string | number)[][],
  matrix?: (string | number)[][],
) {
  const imported = await import('exceljs');
  const { Workbook } = imported.default || imported;
  const book = new Workbook();
  const sheet = book.addWorksheet('Movimentações');
  sheet.addRows(rows);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.columns.forEach((column) => (column.width = 24));
  sheet.autoFilter = { from: 'A1', to: 'J1' };
  if (matrix) {
    const consumption = book.addWorksheet('Consumo por setor');
    consumption.addRows(matrix);
    consumption.getRow(1).font = { bold: true };
    consumption.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];
    consumption.columns.forEach((column, index) => (column.width = index === 0 ? 36 : 24));
  }
  const data = await book.xlsx.writeBuffer();
  return new Uint8Array(data).slice().buffer;
}
