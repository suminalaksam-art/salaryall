// Nepali Bikram Sambat (BS) Calendar & Fiscal Year Utilities (Frontend)

export interface BsMonthMeta {
  bsMonth: number;
  name: string;
  adHint: string;
  adMonth: number;
}

export const BS_MONTHS: BsMonthMeta[] = [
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

export function adToBsPeriod(adYear: number, adMonth: number): {
  bsYear: number;
  bsMonth: number;
  bsMonthName: string;
  label: string;
} {
  const y = Number(adYear) || new Date().getFullYear();
  const m = Number(adMonth) || new Date().getMonth() + 1;
  if (m >= 5) {
    const bsMonth = m - 4;
    const bsYear = y + 57;
    const info = BS_MONTHS[bsMonth - 1];
    return { bsYear, bsMonth, bsMonthName: info.name, label: `${info.name} ${bsYear}` };
  }
  const bsMonth = m + 8;
  const bsYear = y + 56;
  const info = BS_MONTHS[bsMonth - 1];
  return { bsYear, bsMonth, bsMonthName: info.name, label: `${info.name} ${bsYear}` };
}

export function bsToAdPeriod(bsYear: number, bsMonth: number): { adYear: number; adMonth: number } {
  const y = Number(bsYear) || 2083;
  const m = Number(bsMonth) || 8;
  if (m <= 8) {
    return { adYear: y - 57, adMonth: m + 4 };
  }
  return { adYear: y - 56, adMonth: m - 8 };
}

export function formatBsAdPeriod(
  adYear: number,
  adMonth: number,
  bsYear?: number | null,
  bsMonth?: number | null
): string {
  const bs =
    bsYear && bsMonth
      ? {
          bsYear,
          bsMonth,
          bsMonthName: BS_MONTHS[bsMonth - 1]?.name || 'Baisakh',
        }
      : adToBsPeriod(adYear, adMonth);
  const adName = new Date(adYear, adMonth - 1, 1).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
  });
  return `${bs.bsMonthName} ${bs.bsYear} (${adName})`;
}
