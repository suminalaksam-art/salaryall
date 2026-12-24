import PDFDocument from 'pdfkit';
import { formatBsLabel } from './nepaliCalendar.js';

function money(val) {
  return `NPR ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function renderSinglePayslipPage(doc, payslipData) {
  const bsLabel = formatBsLabel(
    payslipData.bs_year,
    payslipData.bs_month,
    payslipData.pay_year,
    payslipData.pay_month
  );
  const adPeriod = `${String(payslipData.pay_month).padStart(2, '0')}/${payslipData.pay_year}`;

  // Header Banner
  doc.fontSize(20).fillColor('#1E1B18').text('SalaryPayroll Statement', 48, 48);
  doc
    .fontSize(10)
    .fillColor('#57534E')
    .text(`Payslip No: ${payslipData.payslip_number}`)
    .text(`Pay Period: ${bsLabel} (${adPeriod})`)
    .text(`Status: ${String(payslipData.status || 'finalized').toUpperCase()}`);

  doc.moveDown(1);
  doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#FDBA74').lineWidth(1.5).stroke();
  doc.moveDown(1);

  // Employee Details
  doc.fontSize(12).fillColor('#1E1B18').text('Employee & Statutory Information');
  doc.moveDown(0.4);
  const pan = payslipData.pan_number || payslipData.tax_id_number || 'N/A';
  const marital = String(payslipData.marital_status || 'single').toUpperCase();
  doc
    .fontSize(9.5)
    .fillColor('#44403C')
    .text(`Name: ${payslipData.first_name} ${payslipData.last_name} (${payslipData.employee_code})`)
    .text(`Department: ${payslipData.department_name || 'N/A'} | Designation: ${payslipData.designation_title || 'N/A'}`)
    .text(`PAN: ${pan} | Marital Status: ${marital} | SSF No: ${payslipData.ssf_number || 'N/A'}`)
    .text(`Working Days: ${payslipData.working_days} | Unpaid Leave (LOP): ${payslipData.unpaid_leave_days} days`)
    .text(`Bank Account: ${payslipData.bank_name || 'Direct Deposit'} (${payslipData.bank_account_number || 'N/A'})`);

  doc.moveDown(1.1);

  // Earnings
  doc.fontSize(12).fillColor('#1E1B18').text('Earnings');
  doc.moveDown(0.4);
  const otHours = Number(payslipData.overtime_hours || 0);
  const otRate = Number(payslipData.overtime_hourly_rate || 0);
  const otLabel =
    otHours > 0
      ? otRate > 0
        ? `Overtime Pay (${otHours.toFixed(1)}h @ ${money(otRate)}/hr)`
        : `Overtime Pay (${otHours.toFixed(1)}h)`
      : 'Overtime Pay';
  const earningsRows = [
    ['Basic Salary', money(payslipData.basic_salary)],
    ['Allowances (Housing, Transport, Medical, Other)', money(payslipData.total_allowances)],
    [otLabel, money(payslipData.overtime_pay)],
    ['Festival / Performance Bonuses', money(payslipData.total_bonuses)],
    ['Gross Salary', money(payslipData.gross_salary)],
  ];
  for (const [label, val] of earningsRows) {
    const y = doc.y;
    const isGross = label === 'Gross Salary';
    doc
      .fontSize(10)
      .fillColor(isGross ? '#1E1B18' : '#44403C')
      .text(label, 48, y);
    doc
      .fontSize(10)
      .fillColor(isGross ? '#1E1B18' : '#292524')
      .text(val, 390, y, { align: 'right', width: 157 });
    doc.moveDown(0.45);
  }

  doc.moveDown(0.7);

  // Deductions & Statutory Contributions
  doc.fontSize(12).fillColor('#1E1B18').text('Deductions & Statutory Withholdings');
  doc.moveDown(0.4);
  const ssfEmp = Number(payslipData.ssf_employee || 0);
  const epfEmp = Number(payslipData.epf_employee || 0);
  const citDed = Number(payslipData.cit_deduction || 0);
  const advDed = Number(payslipData.advance_deduction || 0);
  const knownBreakdown = ssfEmp + epfEmp + citDed + advDed;
  const remainingOther = Math.max(0, Number(payslipData.other_deductions || 0) - knownBreakdown);

  const deductionRows = [
    ['Income Tax Withholding (IRD TDS)', money(payslipData.tax_deduction)],
    ['Unpaid Leave Deduction (LOP)', money(payslipData.unpaid_leave_deduction)],
  ];
  if (ssfEmp > 0) deductionRows.push(['SSF Employee Contribution (11%)', money(ssfEmp)]);
  if (epfEmp > 0) deductionRows.push(['EPF Employee Contribution (10%)', money(epfEmp)]);
  if (citDed > 0) deductionRows.push(['CIT Contribution', money(citDed)]);
  if (advDed > 0) deductionRows.push(['Salary Advance / Peski Recovery', money(advDed)]);
  if (remainingOther > 0 || knownBreakdown === 0) {
    deductionRows.push([
      'Other Statutory / Manual Deductions',
      money(knownBreakdown === 0 ? payslipData.other_deductions : remainingOther),
    ]);
  }

  for (const [label, val] of deductionRows) {
    const y = doc.y;
    doc.fontSize(10).fillColor('#44403C').text(label, 48, y);
    doc.fontSize(10).fillColor('#292524').text(`-${val}`, 390, y, { align: 'right', width: 157 });
    doc.moveDown(0.45);
  }

  if (Number(payslipData.ssf_employer || 0) > 0 || Number(payslipData.epf_employer || 0) > 0) {
    doc.moveDown(0.3);
    doc
      .fontSize(9)
      .fillColor('#57534E')
      .text(
        `Employer Contributions: SSF ${money(payslipData.ssf_employer || 0)} · EPF ${money(
          payslipData.epf_employer || 0
        )}`
      );
  }

  doc.moveDown(0.9);
  doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#FF6B35').lineWidth(1.5).stroke();
  doc.moveDown(0.8);

  const netY = doc.y;
  doc.fontSize(14).fillColor('#EA580C').text('Net Disbursement Pay', 48, netY);
  doc.fontSize(14).fillColor('#EA580C').text(money(payslipData.net_salary), 370, netY, {
    align: 'right',
    width: 177,
  });

  doc.moveDown(2.2);
  doc
    .fontSize(8)
    .fillColor('#78716C')
    .text(
      'Generated by SalaryPayroll Nepal Compliance Engine. Monetary values are locked once payroll is finalized.',
      { align: 'center' }
    );
}

export function streamPayslipPdf(res, payslipData) {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${payslipData.payslip_number}.pdf"`
  );

  doc.pipe(res);
  renderSinglePayslipPage(doc, payslipData);
  doc.end();
}

export function streamBulkPayslipsPdf(res, payslipsList, filename = 'SalaryPayroll_Bulk_Payslips.pdf') {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  doc.pipe(res);
  payslipsList.forEach((ps, index) => {
    if (index > 0) doc.addPage();
    renderSinglePayslipPage(doc, ps);
  });
  doc.end();
}
