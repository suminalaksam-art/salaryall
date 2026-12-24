/**
 * Masks bank account numbers for UI display so sensitive full numbers are never exposed.
 * Example: "0123456789012" -> "*********9012", "12" -> "****12"
 */
export function maskBankAccountNumber(rawAccount: string | null | undefined): string {
  const cleaned = String(rawAccount || '').trim();
  if (!cleaned) return '—';
  if (cleaned.length <= 2) return `****${cleaned}`;
  if (cleaned.length <= 4) return `****${cleaned.slice(-2)}`;
  const visible = cleaned.slice(-4);
  const maskedLen = Math.min(Math.max(cleaned.length - 4, 4), 12);
  return `${'*'.repeat(maskedLen)}${visible}`;
}
