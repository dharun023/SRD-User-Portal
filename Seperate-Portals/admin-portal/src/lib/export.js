import ExcelJS from 'exceljs';

/**
 * Escapes a single CSV cell and guards against spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const EXPORT_COLUMNS = [
  { header: 'Reference Number', key: 'reference_number', width: 18 },
  { header: 'Submitted At', key: 'created_at_iso', width: 24 },
  { header: 'Full Name', key: 'full_name', width: 24 },
  { header: 'Age', key: 'age', width: 8 },
  { header: 'Date of Birth', key: 'date_of_birth_str', width: 14 },
  { header: 'Gender', key: 'gender', width: 10 },
  { header: 'Mobile Number', key: 'mobile_number', width: 18 },
  { header: 'Service Name', key: 'service_name', width: 22 },
  { header: 'Slip Number', key: 'slip_number', width: 16 },
  { header: 'Status', key: 'status', width: 24 },
  { header: 'Customer Notes', key: 'notes', width: 32 },
  { header: 'Staff Remarks', key: 'staff_remarks', width: 32 },
  { header: 'Assigned Staff', key: 'assigned_staff_username', width: 18 },
];

function mapExportRow(row) {
  return {
    reference_number: row.reference_number,
    created_at_iso: row.created_at ? new Date(row.created_at).toISOString() : '',
    full_name: row.full_name,
    age: row.age ?? '',
    date_of_birth_str: row.date_of_birth
      ? new Date(row.date_of_birth).toISOString().slice(0, 10)
      : '',
    gender: row.gender,
    mobile_number: row.mobile_number,
    service_name: row.service_name || '',
    slip_number: row.slip_number || '',
    status: row.status,
    notes: row.notes || '',
    staff_remarks: row.staff_remarks || '',
    assigned_staff_username: row.assigned_staff_username || '',
  };
}

export function buildCsvBuffer(rows) {
  const headerLine = EXPORT_COLUMNS.map((c) => escapeCsvCell(c.header)).join(',');
  const lines = rows.map((row) => {
    const mapped = mapExportRow(row);
    return EXPORT_COLUMNS.map((c) => escapeCsvCell(mapped[c.key])).join(',');
  });
  const csv = [headerLine, ...lines].join('\r\n');
  // Prepend UTF-8 BOM so Excel opens international names cleanly
  return Buffer.from(`\uFEFF${csv}`, 'utf8');
}

export async function buildExcelBuffer(rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SRD Customer Portal';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('SRD Submissions', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = EXPORT_COLUMNS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const row of rows) {
    sheet.addRow(mapExportRow(row));
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: EXPORT_COLUMNS.length },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
