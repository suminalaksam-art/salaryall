// Pure deterministic Nepal payroll calculation engine
// Implements Gross Pay, Dashain Bonus, Loss of Pay (LOP), Overtime, SSF (11%+20%), EPF (10%+10%),
// CIT, Salary Advance (Peski), and Progressive Annual IRD TDS Slabs (Single vs Married)

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates annual and monthly TDS plus per-slab breakdown using progressive IRD tax slabs.
 * Under Nepal Income Tax Act, the 1% Social Security Tax on the lowest slab is waived for SSF contributors.
 */
export function calculateProgressiveTaxDetails({
  monthlyTaxableIncome,
  taxSlabs = [],
  maritalStatus = 'single',
  isSsfEnrolled = false,
}) {
  const annualIncome = roundMoney(Math.max(0, Number(monthlyTaxableIncome || 0) * 12));
  const normalizedStatus = maritalStatus === 'married' ? 'married' : 'single';

  const matchingSlabs = [...(taxSlabs || [])]
    .filter(
      (s) =>
        Number(s.is_active) === 1 &&
        (!s.marital_status || s.marital_status === normalizedStatus)
    )
    .sort((a, b) => Number(a.min_annual_income) - Number(b.min_annual_income));

  const breakdown = [];
  let annualTax = 0;

  for (const slab of matchingSlabs) {
    const min = Number(slab.min_annual_income);
    const max =
      slab.max_annual_income === null || slab.max_annual_income === undefined
        ? Infinity
        : Number(slab.max_annual_income);
    const rawRatePercent = Number(slab.tax_rate_percent);
    const ratePercent = isSsfEnrolled && min === 0 && rawRatePercent <= 1 ? 0 : rawRatePercent;
    const rate = ratePercent / 100;

    const lowerBound = min > 0 ? Math.floor(min) : 0;
    const taxableInBracket =
      annualIncome > lowerBound ? Math.max(0, Math.min(annualIncome, max) - lowerBound) : 0;
    const taxInBracket = taxableInBracket * rate;

    if (taxableInBracket > 0) {
      annualTax += taxInBracket;
    }

    breakdown.push({
      name: slab.slab_name,
      taxable: roundMoney(taxableInBracket),
      rate: ratePercent,
      tax: roundMoney(taxInBracket),
    });
  }

  return {
    annualIncome,
    annualTax: roundMoney(annualTax),
    monthlyTax: roundMoney(annualTax / 12),
    breakdown,
  };
}

/**
 * Calculates monthly TDS using progressive annual IRD tax slabs for the employee's marital status.
 */
export function calculateProgressiveMonthlyTax(params) {
  return calculateProgressiveTaxDetails(params).monthlyTax;
}

/**
 * Computes a complete monthly payroll row including Nepal statutory deductions and Peski advances.
 */
export function computePayrollBreakdown({
  structure,
  settings = {},
  maritalStatus = 'single',
  enrollSsf = 1,
  enrollEpf = 0,
  citMonthlyAmount = 0,
  workingDays = 26,
  unpaidLeaveDays = 0,
  overtimeHours = 0,
  bonusesTotal = 0,
  manualDeductionsTotal = 0,
  advanceInstallmentTotal = 0,
  includeDashainBonus = false,
  taxSlabs = [],
}) {
  const safeWorkingDays = Math.max(1, Number(workingDays) || Number(settings.working_days_per_month) || 26);
  const otMultiplier = Number(settings.overtime_multiplier || 1.5);
  const basicSalary = roundMoney(structure.basic_salary);
  const totalAllowances = roundMoney(
    Number(structure.housing_allowance || 0) +
      Number(structure.transport_allowance || 0) +
      Number(structure.medical_allowance || 0) +
      Number(structure.other_allowances || 0)
  );

  const safeOvertimeHours = roundMoney(Math.max(0, Number(overtimeHours || 0)));
  const hourlyRate = basicSalary / (safeWorkingDays * 8);
  const overtimeBaseHourlyRate = roundMoney(hourlyRate);
  const overtimeHourlyRate = roundMoney(hourlyRate * otMultiplier);
  const overtimePay = roundMoney(safeOvertimeHours * hourlyRate * otMultiplier);

  const dashainMultiplier = Number(settings.dashain_bonus_multiplier ?? 1);
  const dashainBonus = includeDashainBonus ? roundMoney(basicSalary * dashainMultiplier) : 0;
  const totalBonuses = roundMoney(Number(bonusesTotal || 0) + dashainBonus);

  const grossSalary = roundMoney(basicSalary + totalAllowances + overtimePay + totalBonuses);

  // Loss of Pay (LOP) deduction for approved unpaid leave days
  const dailyRate = (basicSalary + totalAllowances) / safeWorkingDays;
  const unpaidLeaveDeduction = roundMoney(Number(unpaidLeaveDays || 0) * dailyRate);

  // Statutory SSF & EPF
  const ssfEmpPct = Number(settings.ssf_employee_percent ?? 11);
  const ssfErPct = Number(settings.ssf_employer_percent ?? 20);
  const epfEmpPct = Number(settings.epf_employee_percent ?? structure.provident_fund_percent ?? 10);
  const epfErPct = Number(settings.epf_employer_percent ?? 10);

  const isSsf = Number(enrollSsf) === 1;
  const isEpf = Number(enrollEpf) === 1;

  const ssfEmployee = isSsf ? roundMoney(basicSalary * (ssfEmpPct / 100)) : 0;
  const ssfEmployer = isSsf ? roundMoney(basicSalary * (ssfErPct / 100)) : 0;
  const epfEmployee = isEpf ? roundMoney(basicSalary * (epfEmpPct / 100)) : 0;
  const epfEmployer = isEpf ? roundMoney(basicSalary * (epfErPct / 100)) : 0;
  const citDeduction = roundMoney(Math.max(0, Number(citMonthlyAmount || 0)));

  // Fallback legacy PF % if neither SSF nor EPF is enabled but structure has PF %
  const legacyPf =
    !isSsf && !isEpf
      ? roundMoney(basicSalary * (Number(structure.provident_fund_percent || 0) / 100))
      : 0;

  const advanceDeduction = roundMoney(Math.max(0, Number(advanceInstallmentTotal || 0)));
  const otherDeductions = roundMoney(
    ssfEmployee + epfEmployee + citDeduction + legacyPf + Number(manualDeductionsTotal || 0) + advanceDeduction
  );

  // Taxable monthly income deducts SSF/EPF/CIT retirement contributions (up to Nepal IRD cap)
  const monthlyCitCap = Number(settings.cit_max_annual_limit || 300000) / 12;
  const retirementTaxShield = Math.min(
    monthlyCitCap,
    ssfEmployee + epfEmployee + citDeduction + legacyPf
  );
  const taxableMonthly = Math.max(0, grossSalary - unpaidLeaveDeduction - retirementTaxShield);

  const taxDetails = calculateProgressiveTaxDetails({
    monthlyTaxableIncome: taxableMonthly,
    taxSlabs,
    maritalStatus,
    isSsfEnrolled: isSsf,
  });
  const taxDeduction = taxDetails.monthlyTax;

  const netSalary = roundMoney(
    Math.max(0, grossSalary - taxDeduction - unpaidLeaveDeduction - otherDeductions)
  );

  return {
    workingDays: safeWorkingDays,
    unpaidLeaveDays: roundMoney(unpaidLeaveDays),
    basicSalary,
    totalAllowances,
    overtimeHours: safeOvertimeHours,
    overtimeMultiplier: otMultiplier,
    overtimeBaseHourlyRate,
    overtimeHourlyRate,
    overtimePay,
    totalBonuses,
    dashainBonus,
    grossSalary,
    retirementTaxShield: roundMoney(retirementTaxShield),
    taxableMonthly: roundMoney(taxableMonthly),
    taxDetails,
    taxDeduction,
    unpaidLeaveDeduction,
    ssfEmployee,
    ssfEmployer,
    epfEmployee,
    epfEmployer,
    citDeduction,
    advanceDeduction,
    otherDeductions,
    netSalary,
  };
}
