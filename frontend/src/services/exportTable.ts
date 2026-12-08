export interface ExportColumn<T> {
  header: string;
  accessor: (row: T) => string | number | boolean | null | undefined;
}

export interface ExportTableOptions<T> {
  filename: string;
  columns: ExportColumn<T>[];
  rows: T[];
}

function escapeCsvCell(rawValue: string | number | boolean | null | undefined): string {
  if (rawValue === null || rawValue === undefined) return '';
  let str = String(rawValue);

  // Guard spreadsheet formula injection on exported CSV cells
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTableToCsv<T>({ filename, columns, rows }: ExportTableOptions<T>): void {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(col.accessor(row))).join(',')
  );

  const csvContent = [headerLine, ...dataLines].join('\n');
  const safeFilename = filename.endsWith('.csv') ? filename : `${filename}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const ExportTable = {
  toCsv: exportTableToCsv,
};
