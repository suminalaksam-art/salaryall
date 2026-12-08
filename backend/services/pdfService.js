import PDFDocument from 'pdfkit';

function money(val) {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function streamPayslipPdf(res, payslipData) {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${payslipData.payslip_number}.pdf"`
  );

  doc.pipe(res);

  // Header
  doc.fontSize(20).fillColor('#0F172A').text('SalaryAll Payroll Statement', { align: 'left' });
  doc
    .fontSize(10)
    .fillColor('#475569')
    .text(`Payslip Number: ${payslipData.payslip_number}`)
    .text(`Pay Period: ${String(payslipData.pay_month).padStart(2, '0')}/${payslipData.pay_year}`)
    .text(`Status: ${String(payslipData.status).toUpperCase()}`);

  doc.moveDown(1.2);
  doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#CBD5E1').stroke();
  doc.moveDown(1);

  // Employee Details
  doc.fontSize(12).fillColor('#0F172A').text('Employee Information');
  doc.moveDown(0.4);
  doc
    .fontSize(10)
    .fillColor('#334155')
    .text(`Name: ${payslipData.first_name} ${payslipData.last_name} (${payslipData.employee_code})`)
    .text(`Department: ${payslipData.department_name || 'N/A'} | Designation: ${payslipData.designation_title || 'N/A'}`)
    .text(`Working Days: ${payslipData.working_days} | Unpaid Leave Days: ${payslipData.unpaid_leave_days}`)
    .text(`Bank Account: ${payslipData.bank_name || 'Direct Deposit'} (${payslipData.bank_account_number || 'N/A'})`);

  doc.moveDown(1.2);

  // Earnings Section
  doc.fontSize(12).fillColor('#0F172A').text('Earnings');
  doc.moveDown(0.4);
  const earningsRows = [
    ['Basic Salary', money(payslipData.basic_salary)],
    ['Allowances (Housing, Transport, Medical, Other)', money(payslipData.total_allowances)],
    ['Overtime Pay', money(payslipData.overtime_pay)],
    ['Bonuses', money(payslipData.total_bonuses)],
    ['Gross Salary', money(payslipData.gross_salary)],
  ];
  for (const [label, val] of earningsRows) {
    const y = doc.y;
    doc.fontSize(10).fillColor('#334155').text(label, 48, y);
    doc.fontSize(10).fillColor('#0F172A').text(val, 400, y, { align: 'right', width: 147 });
    doc.moveDown(0.4);
  }

  doc.moveDown(0.8);

  // Deductions Section
  doc.fontSize(12).fillColor('#0F172A').text('Deductions');
  doc.moveDown(0.4);
  const deductionRows = [
    ['Income Tax Withholding', money(payslipData.tax_deduction)],
    ['Unpaid Leave Deduction (LOP)', money(payslipData.unpaid_leave_deduction)],
    ['Provident Fund & Other Deductions', money(payslipData.other_deductions)],
  ];
  for (const [label, val] of deductionRows) {
    const y = doc.y;
    doc.fontSize(10).fillColor('#334155').text(label, 48, y);
    doc.fontSize(10).fillColor('#0F172A').text(`-${val}`, 400, y, { align: 'right', width: 147 });
    doc.moveDown(0.4);
  }

  doc.moveDown(1);
  doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#0F766E').lineWidth(1.5).stroke();
  doc.moveDown(0.8);

  const netY = doc.y;
  doc.fontSize(14).fillColor('#0F766E').text('Net Disbursement Pay', 48, netY);
  doc.fontSize(14).fillColor('#0F766E').text(money(payslipData.net_salary), 380, netY, {
    align: 'right',
    width: 167,
  });

  doc.moveDown(2.5);
  doc
    .fontSize(8)
    .fillColor('#64748B')
    .text(
      'This statement is system-generated from finalized payroll records. Monetary values are immutable once finalized.',
      { align: 'center' }
    );

  doc.end();
}
