import crypto from 'crypto';
import { HttpError } from '../middleware/errorHandler.js';

const ALLOWED_ESEWA_HOSTS = new Set([
  'rc-epay.esewa.com.np',
  'epay.esewa.com.np',
  'uat.esewa.com.np',
]);

export function getEsewaConfig() {
  const productCode = (process.env.ESEWA_PRODUCT_CODE || '').trim();
  const secretKey = (process.env.ESEWA_SECRET_KEY || '').trim();
  const formUrl = (
    process.env.ESEWA_FORM_URL || 'https://rc-epay.esewa.com.np/api/epay/main/v2/form'
  ).trim();
  const statusUrl = (
    process.env.ESEWA_STATUS_URL || 'https://rc-epay.esewa.com.np/api/epay/transaction/status/'
  ).trim();
  const callbackBaseUrl = (process.env.ESEWA_CALLBACK_BASE_URL || '').trim().replace(/\/+$/, '');

  if (!productCode || !secretKey) {
    throw new HttpError(
      503,
      'eSewa Test Mode is not configured on the server. Set ESEWA_PRODUCT_CODE and ESEWA_SECRET_KEY in your .env file and restart the server.'
    );
  }

  validateEsewaUrl(formUrl, 'ESEWA_FORM_URL');
  validateEsewaUrl(statusUrl, 'ESEWA_STATUS_URL');

  const isTestMode =
    productCode === 'EPAYTEST' ||
    formUrl.includes('rc-epay.esewa.com.np') ||
    formUrl.includes('uat.esewa.com.np');

  return {
    productCode,
    secretKey,
    formUrl,
    statusUrl,
    callbackBaseUrl,
    isTestMode,
  };
}

function validateEsewaUrl(rawUrl, label) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new HttpError(500, `Invalid ${label} configuration`);
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_ESEWA_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new HttpError(500, `${label} must point to an official eSewa HTTPS host`);
  }
  return parsed;
}

export function formatEsewaAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new HttpError(400, 'Payroll net amount must be greater than zero for eSewa payment');
  }
  return num.toFixed(2);
}

export function normalizeAmountCents(value) {
  if (value === null || value === undefined) return NaN;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
}

export function amountsMatch(a, b) {
  const centsA = normalizeAmountCents(a);
  const centsB = normalizeAmountCents(b);
  return Number.isFinite(centsA) && Number.isFinite(centsB) && centsA === centsB;
}

export function generateTransactionUuid(payrollId) {
  const randomSuffix = crypto.randomBytes(6).toString('hex');
  return `SAL-${payrollId}-${Date.now()}-${randomSuffix}`;
}

export function signEsewaMessage(message, secretKey) {
  return crypto.createHmac('sha256', secretKey).update(message, 'utf8').digest('base64');
}

export function buildInitiationSignature({ totalAmount, transactionUuid, productCode, secretKey }) {
  const signedFieldNames = 'total_amount,transaction_uuid,product_code';
  const message = `total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${productCode}`;
  const signature = signEsewaMessage(message, secretKey);
  return { signedFieldNames, signature, message };
}

export function decodeEsewaCallbackData(base64Data) {
  if (!base64Data || typeof base64Data !== 'string') {
    throw new HttpError(400, 'Missing eSewa callback payload');
  }
  try {
    const normalized = base64Data.replace(/ /g, '+');
    const jsonText = Buffer.from(normalized, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Callback payload must be an object');
    }
    return parsed;
  } catch {
    throw new HttpError(400, 'Invalid eSewa callback payload');
  }
}

export function verifyEsewaResponseSignature(payload, secretKey) {
  const signedFieldNames = String(payload.signed_field_names || '').trim();
  const receivedSig = String(payload.signature || '').trim();
  if (!signedFieldNames || !receivedSig) {
    return { valid: false, reason: 'Missing signed_field_names or signature' };
  }

  const fields = signedFieldNames
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);

  const requiredFields = ['total_amount', 'transaction_uuid', 'product_code', 'status'];
  for (const reqField of requiredFields) {
    if (!fields.includes(reqField)) {
      return { valid: false, reason: `Required signed field missing: ${reqField}` };
    }
  }

  const message = fields.map((field) => `${field}=${payload[field] ?? ''}`).join(',');
  const expectedSig = signEsewaMessage(message, secretKey);

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const receivedBuf = Buffer.from(receivedSig, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return { valid: false, reason: 'Signature mismatch' };
  }

  const matches = crypto.timingSafeEqual(expectedBuf, receivedBuf);
  return matches
    ? { valid: true }
    : { valid: false, reason: 'Signature mismatch' };
}

export async function verifyEsewaTransactionStatus({
  statusUrl,
  productCode,
  totalAmount,
  transactionUuid,
}) {
  const baseUrl = validateEsewaUrl(statusUrl, 'ESEWA_STATUS_URL');
  baseUrl.searchParams.set('product_code', String(productCode));
  baseUrl.searchParams.set('total_amount', String(totalAmount));
  baseUrl.searchParams.set('transaction_uuid', String(transactionUuid));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(baseUrl.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new HttpError(502, `eSewa status check returned HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || typeof data !== 'object') {
      throw new HttpError(502, 'Unexpected response from eSewa status check API');
    }
    return data;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (err?.name === 'AbortError') {
      throw new HttpError(504, 'eSewa status verification timed out');
    }
    throw new HttpError(502, 'Unable to reach eSewa status verification API');
  } finally {
    clearTimeout(timeout);
  }
}

export function resolveCallbackBaseUrl(req, configuredBaseUrl) {
  if (configuredBaseUrl) {
    const parsed = new URL(configuredBaseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new HttpError(500, 'ESEWA_CALLBACK_BASE_URL must use http or https');
    }
    return configuredBaseUrl.replace(/\/+$/, '');
  }

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto === 'https' || req.protocol === 'https' ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  if (!host || !/^[a-zA-Z0-9.:-]+$/.test(host)) {
    throw new HttpError(500, 'Unable to determine callback host URL');
  }
  return `${protocol}://${host}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderEsewaCallbackHtml({
  tone = 'success',
  title,
  message,
  details = [],
  postMessagePayload = null,
}) {
  const accent =
    tone === 'success'
      ? { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', badge: '#10B981' }
      : tone === 'warning'
        ? { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', badge: '#D97706' }
        : { bg: '#FEF2F2', border: '#FECACA', text: '#B91C1C', badge: '#DC2626' };

  const detailsHtml = details
    .filter((item) => item && item.value !== undefined && item.value !== null && item.value !== '')
    .map(
      (item) =>
        `<div class="row"><span class="label">${escapeHtml(item.label)}</span><span class="val">${escapeHtml(item.value)}</span></div>`
    )
    .join('');

  const safeJsonPayload = postMessagePayload
    ? JSON.stringify(postMessagePayload).replace(/</g, '\\u003c')
    : 'null';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — SalaryAll eSewa Test Mode</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #F8FAFC; color: #0F172A; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; box-sizing: border-box; }
    .card { width: 100%; max-width: 440px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 30px -12px rgba(15, 23, 42, 0.14); }
    .head { background: #0F172A; color: #FFFFFF; padding: 18px 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { font-weight: 700; font-size: 15px; }
    .badge { background: #FEF3C7; color: #92400E; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 999px; letter-spacing: 0.04em; }
    .body { padding: 22px; }
    .banner { background: ${accent.bg}; border: 1px solid ${accent.border}; color: ${accent.text}; border-radius: 12px; padding: 14px; }
    .banner h1 { margin: 0 0 6px; font-size: 17px; }
    .banner p { margin: 0; font-size: 13px; line-height: 1.5; }
    .rows { margin-top: 16px; border-top: 1px solid #E2E8F0; padding-top: 12px; font-size: 13px; }
    .row { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; }
    .label { color: #64748B; }
    .val { font-weight: 600; text-align: right; word-break: break-all; }
    .actions { margin-top: 20px; display: flex; justify-content: flex-end; }
    button { background: ${accent.badge}; color: #FFFFFF; border: 0; border-radius: 10px; padding: 10px 18px; font-weight: 600; font-size: 13px; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="brand">SalaryAll · eSewa ePay v2</div>
      <div class="badge">TEST MODE</div>
    </div>
    <div class="body">
      <div class="banner">
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(message)}</p>
      </div>
      ${detailsHtml ? `<div class="rows">${detailsHtml}</div>` : ''}
      <div class="actions">
        <button type="button" onclick="window.close()">Close Window &amp; Return</button>
      </div>
    </div>
  </div>
  <script>
    (function () {
      var payload = ${safeJsonPayload};
      if (payload && window.opener && !window.opener.closed) {
        try {
          window.opener.postMessage(payload, '*');
        } catch (e) {}
      }
    })();
  </script>
</body>
</html>`;
}
