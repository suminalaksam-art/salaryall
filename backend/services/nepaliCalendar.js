// Nepali Bikram Sambat (BS) Calendar & Fiscal Year Utilities (Backend)

export const BS_MONTHS = [
  { bsMonth: 1, name: 'Baisakh', adHint: 'Apr/May', adMonth: 5 },
  { bsMonth: 2, name: 'Jestha', adHint: 'May/Jun', adMonth: 6 },
  { bsMonth: 3, name: 'Ashadh', adHint: 'Jun/Jul', adMonth: 7 },
  { bsMonth: 4, name: 'Shrawan', adHint: 'Jul/Aug', adMonth: 8 },
  { bsMonth: 5, name: 'Bhadra', adHint: 'Aug/Sep', adMonth: 9 },
  { bsMonth: 6, name: 'Ashwin', adHint: 'Sep/Oct', adMonth: 10 },
  { bsMonth: 7, name: 'Kartik', adHint: 'Oct/Nov', adMonth: 11 },
  { bsMonth: 8, name: 'Mangsir', adHint: 'Nov/Dec', adMonth: 12 },
  { bsMonth: 9, name: 'Poush', adHint: 'Dec/Jan', adMonth: 1 },
  { bsMonth: 10, name: 'Magh', adHint: 'Jan/Feb', adMonth: 2 },
  { bsMonth: 11, name: 'Falgun', adHint: 'Feb/Mar', adMonth: 3 },
  { bsMonth: 12, name: 'Chaitra', adHint: 'Mar/Apr', adMonth: 4 },
];

export function adToBsPeriod(adYear, adMonth) {
  const y = Number(adYear) || new Date().getFullYear();
  const m = Number(adMonth) || new Date().getMonth() + 1;
  // Approximate BS mapping:
  // AD May(5)..Dec(12) -> BS Month 1..8 in year (y + 57)
  // AD Jan(1)..Apr(4)  -> BS Month 9..12 in year (y + 56)
  if (m >= 5) {
    const bsMonth = m - 4;
    const bsYear = y + 57;
    const info = BS_MONTHS[bsMonth - 1];
    return {
      bsYear,
      bsMonth,
      bsMonthName: info.name,
      label: `${info.name} ${bsYear}`,
    };
  }
  const bsMonth = m + 8;
  const bsYear = y + 56;
  const info = BS_MONTHS[bsMonth - 1];
  return {
    bsYear,
    bsMonth,
    bsMonthName: info.name,
    label: `${info.name} ${bsYear}`,
  };
}

export function bsToAdPeriod(bsYear, bsMonth) {
  const y = Number(bsYear) || 2083;
  const m = Number(bsMonth) || 8;
  if (m <= 8) {
    return {
      adYear: y - 57,
      adMonth: m + 4,
    };
  }
  return {
    adYear: y - 56,
    adMonth: m - 8,
  };
}

export function formatBsLabel(bsYear, bsMonth, adYear, adMonth) {
  if (bsYear && bsMonth) {
    const info = BS_MONTHS[Number(bsMonth) - 1];
    if (info) return `${info.name} ${bsYear}`;
  }
  return adToBsPeriod(adYear, adMonth).label;
}

/**
 * Returns Nepal's fiscal year (e.g. '2083/84') for a given BS or AD period.
 * Nepal's fiscal year begins in Shrawan (BS month 4) and ends in Ashadh (BS month 3).
 */
export function getFiscalYearForPeriod(bsYear, bsMonth, adYear, adMonth) {
  const resolved =
    bsYear && bsMonth
      ? { bsYear: Number(bsYear), bsMonth: Number(bsMonth) }
      : adToBsPeriod(adYear, adMonth);
  const startYear = resolved.bsMonth >= 4 ? resolved.bsYear : resolved.bsYear - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}/${endShort}`;
}
