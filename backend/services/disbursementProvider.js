import crypto from 'crypto';

/**
 * Masks a bank account number so only the last 4 digits (or last 2 for short accounts) are visible.
 * Example: "0123456789012" -> "*********9012", "12" -> "**12"
 */
export function maskBankAccountNumber(rawAccount) {
  const cleaned = String(rawAccount || '').trim();
  if (!cleaned) return '';
  if (cleaned.length <= 2) return `****${cleaned}`;
  if (cleaned.length <= 4) return `${'*'.repeat(4)}${cleaned.slice(-2)}`;
  const visible = cleaned.slice(-4);
  const maskedLen = Math.min(Math.max(cleaned.length - 4, 4), 12);
  return `${'*'.repeat(maskedLen)}${visible}`;
}

/**
 * Builds a non-sensitive bank details reference fingerprint for audit & history logs
 * without storing full account numbers inside disbursement logs.
 */
export function buildBankDetailsReference({ bankName, bankBranch, bankAccountNumber }) {
  const cleanName = String(bankName || '').trim();
  const cleanBranch = String(bankBranch || '').trim();
  const cleanAcct = String(bankAccountNumber || '').trim();
  if (!cleanName && !cleanAcct) return null;
  const fingerprint = crypto
    .createHash('sha256')
    .update(`${cleanName}|${cleanBranch}|${cleanAcct}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
  return `BNK-${fingerprint}`;
}

/**
 * Validates whether an employee has usable bank details for electronic transfer.
 */
export function validateEmployeeBankDetails(employee, paymentMethod = 'bank_transfer') {
  const bankName = String(employee?.bank_name || '').trim();
  const bankBranch = String(employee?.bank_branch || '').trim();
  const bankAccountNumber = String(employee?.bank_account_number || '').trim();
  const accountAlnum = bankAccountNumber.replace(/[^a-zA-Z0-9]/g, '');

  if (paymentMethod !== 'bank_transfer') {
    return {
      valid: true,
      errors: [],
      bankName: bankName || null,
      bankBranch: bankBranch || null,
      maskedAccount: maskBankAccountNumber(bankAccountNumber) || null,
      bankDetailsRef: buildBankDetailsReference({ bankName, bankBranch, bankAccountNumber }),
    };
  }

  const errors = [];
  if (!bankName || bankName.length < 2) {
    errors.push('Bank name is missing');
  }
  if (!bankAccountNumber) {
    errors.push('Bank account number is missing');
  } else if (accountAlnum.length < 2) {
    errors.push('Bank account number is invalid');
  }

  return {
    valid: errors.length === 0,
    errors,
    bankName: bankName || null,
    bankBranch: bankBranch || null,
    maskedAccount: maskBankAccountNumber(bankAccountNumber) || null,
    bankDetailsRef: buildBankDetailsReference({ bankName, bankBranch, bankAccountNumber }),
  };
}

export function generateTransactionReference(payrollId, prefix = 'DISB') {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-P${payrollId}-${rand}`;
}

export function generateBatchReference() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BATCH-${datePart}-${rand}`;
}

/**
 * Reads server-side disbursement provider configuration.
 * Credentials are strictly confined to process.env and never exposed in API responses.
 */
export function getDisbursementProviderConfig() {
  const rawMode = String(process.env.DISBURSEMENT_MODE || 'simulated').trim().toLowerCase();
  const isLive = rawMode === 'live';
  const configuredProvider = String(process.env.DISBURSEMENT_PROVIDER || '').trim();
  const apiUrl = String(process.env.DISBURSEMENT_API_URL || '').trim();
  const apiKey = String(process.env.DISBURSEMENT_API_KEY || '').trim();
  const clientSecret = String(process.env.DISBURSEMENT_CLIENT_SECRET || '').trim();
  const sourceAccount = String(process.env.DISBURSEMENT_SOURCE_ACCOUNT || '').trim();

  if (isLive) {
    return {
      mode: 'live',
      isSimulated: false,
      providerName: configuredProvider || 'Nepal Bank API',
      configured: Boolean(apiUrl && apiKey && sourceAccount),
      apiUrl,
      apiKey,
      clientSecret,
      sourceAccount,
    };
  }

  return {
    mode: 'simulated',
    isSimulated: true,
    providerName: configuredProvider || 'Simulated Nepal Bank Transfer (Dev Mode)',
    configured: true,
  };
}

/**
 * Returns only safe, public-to-admin provider metadata (zero secrets).
 */
export function getPublicDisbursementConfig() {
  const cfg = getDisbursementProviderConfig();
  return {
    mode: cfg.mode,
    isSimulated: cfg.isSimulated,
    providerName: cfg.providerName,
    configured: cfg.configured,
    supportedMethods: ['bank_transfer', 'cheque', 'cash'],
  };
}

/**
 * Pluggable payment execution layer.
 * - In 'simulated' mode: emulates real asynchronous bank gateway responses clearly labeled as simulated.
 * - In 'live' mode: ready to dispatch HTTPS requests to a configured Nepalese bank API / ConnectIPS / bulk payout provider.
 */
export async function executeProviderDisbursement({
  transactionReference,
  amount,
  paymentMethod,
  bankName,
  bankAccountNumber,
  bankAccountMasked,
  employeeCode,
  employeeName,
  paymentDate,
  simulateOutcome = 'success',
}) {
  const cfg = getDisbursementProviderConfig();

  if (cfg.isSimulated) {
    // Brief delay simulates a network round-trip to a bank gateway
    await new Promise((resolve) => setTimeout(resolve, 120));

    const outcome = ['success', 'failed', 'cancelled', 'processing'].includes(simulateOutcome)
      ? simulateOutcome
      : 'success';

    if (outcome === 'failed') {
      return {
        status: 'failed',
        providerName: cfg.providerName,
        mode: 'simulated',
        providerReference: null,
        failureReason: 'Simulated bank gateway rejection: beneficiary bank temporarily unavailable or declined.',
        rawResponse: {
          simulated: true,
          code: 'SIM_BANK_DECLINED',
          transactionReference,
          employeeCode,
          amount: Number(amount),
          bankName,
          accountMasked: bankAccountMasked,
          timestamp: new Date().toISOString(),
        },
      };
    }

    if (outcome === 'cancelled') {
      return {
        status: 'cancelled',
        providerName: cfg.providerName,
        mode: 'simulated',
        providerReference: null,
        failureReason: 'Disbursement cancelled in simulated payment gateway before settlement.',
        rawResponse: {
          simulated: true,
          code: 'SIM_CANCELLED',
          transactionReference,
          timestamp: new Date().toISOString(),
        },
      };
    }

    if (outcome === 'processing') {
      return {
        status: 'processing',
        providerName: cfg.providerName,
        mode: 'simulated',
        providerReference: `SIM-PENDING-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        failureReason: null,
        rawResponse: {
          simulated: true,
          code: 'SIM_PENDING_SETTLEMENT',
          transactionReference,
          timestamp: new Date().toISOString(),
        },
      };
    }

    return {
      status: 'paid',
      providerName: cfg.providerName,
      mode: 'simulated',
      providerReference: `SIM-NCHL-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      failureReason: null,
      rawResponse: {
        simulated: true,
        code: 'SIM_SETTLED_OK',
        transactionReference,
        employeeCode,
        employeeName,
        amount: Number(amount),
        paymentMethod,
        bankName,
        accountMasked: bankAccountMasked,
        paymentDate,
        timestamp: new Date().toISOString(),
      },
    };
  }

  // Live provider integration boundary (never uses simulateOutcome)
  if (!cfg.configured) {
    return {
      status: 'failed',
      providerName: cfg.providerName,
      mode: 'live',
      providerReference: null,
      failureReason:
        'Live disbursement provider credentials are not configured on the server. Set DISBURSEMENT_API_URL, DISBURSEMENT_API_KEY, and DISBURSEMENT_SOURCE_ACCOUNT in .env.',
      rawResponse: { error: 'LIVE_CONFIG_MISSING' },
    };
  }

  // Validate configured provider endpoint is HTTPS and non-loopback
  let parsedUrl;
  try {
    parsedUrl = new URL(cfg.apiUrl);
  } catch {
    return {
      status: 'failed',
      providerName: cfg.providerName,
      mode: 'live',
      providerReference: null,
      failureReason: 'Configured DISBURSEMENT_API_URL is invalid.',
      rawResponse: { error: 'INVALID_PROVIDER_URL' },
    };
  }
  const host = parsedUrl.hostname.toLowerCase();
  if (
    parsedUrl.protocol !== 'https:' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return {
      status: 'failed',
      providerName: cfg.providerName,
      mode: 'live',
      providerReference: null,
      failureReason: 'DISBURSEMENT_API_URL must be an external HTTPS banking endpoint.',
      rawResponse: { error: 'DISALLOWED_PROVIDER_URL' },
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        transactionReference,
        sourceAccount: cfg.sourceAccount,
        beneficiaryName: employeeName,
        beneficiaryCode: employeeCode,
        bankName,
        accountNumber: bankAccountNumber,
        amount: Number(amount).toFixed(2),
        currency: 'NPR',
        paymentMethod,
        paymentDate,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        status: 'failed',
        providerName: cfg.providerName,
        mode: 'live',
        providerReference: payload?.reference || null,
        failureReason: payload?.message || `Bank API returned HTTP ${response.status}`,
        rawResponse: { status: response.status, code: payload?.code || null },
      };
    }

    const remoteStatus = String(payload?.status || '').toUpperCase();
    if (remoteStatus === 'SUCCESS' || remoteStatus === 'PAID' || remoteStatus === 'COMPLETE') {
      return {
        status: 'paid',
        providerName: cfg.providerName,
        mode: 'live',
        providerReference: String(payload?.providerReference || payload?.reference || transactionReference),
        failureReason: null,
        rawResponse: { status: remoteStatus, reference: payload?.reference || null },
      };
    }
    if (remoteStatus === 'PROCESSING' || remoteStatus === 'PENDING') {
      return {
        status: 'processing',
        providerName: cfg.providerName,
        mode: 'live',
        providerReference: payload?.providerReference ? String(payload.providerReference) : null,
        failureReason: null,
        rawResponse: { status: remoteStatus },
      };
    }
    return {
      status: 'failed',
      providerName: cfg.providerName,
      mode: 'live',
      providerReference: payload?.providerReference ? String(payload.providerReference) : null,
      failureReason: payload?.message || `Provider returned status: ${remoteStatus || 'UNKNOWN'}`,
      rawResponse: { status: remoteStatus || 'UNKNOWN' },
    };
  } catch (err) {
    return {
      status: 'failed',
      providerName: cfg.providerName,
      mode: 'live',
      providerReference: null,
      failureReason: err instanceof Error ? err.message : 'Unable to reach banking API provider',
      rawResponse: { error: 'NETWORK_ERROR' },
    };
  }
}
