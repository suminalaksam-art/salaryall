// Pure deterministic payroll calculation engine
// Implements Gross Pay, Loss of Pay (unpaid leaves), Overtime, PF, and Progressive Annual Tax Slabs

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates monthly income tax using progressive annual tax slabs.
 * @param {number} monthlyTaxableGross
 * @param {Array<{min_annual_income: number, max_annual_income: number|null, tax_rate_percent: number, is_active: number}>} taxSlabs
 */
export function calculateProgressiveMonthlyTax(monthlyTaxableGross, taxSlabs) {
  const annualIncome = Math.max(0, Number(monthlyTaxableGross) * 12);
  const activeSlabs = [...(taxSlabs || [])]
    .filter((s) => Number(s.is_active) === 1)
    .sort((a, b) => Number(a.min_annual_income) - Number(b.min_annual_income));

  let annualTax = 0;

  for (const slab of activeSlabs) {
    const min = Number(slab.min_annual_income);
    const max = slab.max_annual_income === null || slab.max_annual_income === undefined
      ? Infinity
      : Number(slab.max_annual_income);
    const rate = Number(slab.tax_rate_percent) / 100;

    if (annualIncome <= min) break;

    const lowerBound = min > 0 ? Math.floor(min) : 0;
    const taxableInBracket = Math.min(annualIncome, max) - lowerBound;
    if (taxableInBracket > 0) {
      annualTax += taxableInBracket * rate;
    }
  }

  return roundMoney(annualTax / 12);
}

/**
 * Computes a complete monthly payroll row from salary structure, attendance, unpaid leaves, bonuses, deductions, and tax slabs.
 */
export function computePayrollBreakdown({
  structure,
  workingDays = 22,
  unpaidLeaveDays = 0,
  overtimeHours = 0,
  bonusesTotal = 0,
  manualDeductionsTotal = 0,
  taxSlabs = [],
}) {
  const safeWorkingDays = Math.max(1, Number(workingDays) || 22);
  const basicSalary = roundMoney(structure.basic_salary);
  const totalAllowances = roundMoney(
    Number(structure.housing_allowance || 0) +
      Number(structure.transport_allowance || 0) +
      Number(structure.medical_allowance || 0) +
      Number(structure.other_allowances || 0)
  );

  // Overtime calculated at 1.5x hourly rate assuming 8-hour workday
  const hourlyRate = basicSalary / (safeWorkingDays * 8);
  const overtimePay = roundMoney(Number(overtimeHours || 0) * hourlyRate * 1.5);
  const totalBonuses = roundMoney(bonusesTotal);

  const grossSalary = roundMoney(basicSalary + totalAllowances + overtimePay + totalBonuses);

  // Loss of Pay (LOP) deduction for approved unpaid leave days
  const dailyRate = (basicSalary + totalAllowances) / safeWorkingDays;
  const unpaidLeaveDeduction = roundMoney(Number(unpaidLeaveDays || 0) * dailyRate);

  const providentFundDeduction = roundMoney(
    basicSalary * (Number(structure.provident_fund_percent || 0) / 100)
  );
  const otherDeductions = roundMoney(providentFundDeduction + Number(manualDeductionsTotal || 0));

  const taxableMonthly = Math.max(0, grossSalary - unpaidLeaveDeduction);
  const taxDeduction = calculateProgressiveMonthlyTax(taxableMonthly, taxSlabs);

  const netSalary = roundMoney(
    Math.max(0, grossSalary - taxDeduction - unpaidLeaveDeduction - otherDeductions)
  );

  return {
    workingDays: safeWorkingDays,
    unpaidLeaveDays: roundMoney(unpaidLeaveDays),
    basicSalary,
    totalAllowances,
    overtimePay,
    totalBonuses,
    grossSalary,
    taxDeduction,
    unpaidLeaveDeduction,
    otherDeductions,
    providentFundDeduction,
    netSalary,
  };
}
