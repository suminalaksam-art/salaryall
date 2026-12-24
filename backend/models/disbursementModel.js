import { execute, queryAll, queryOne } from '../config/db.js';
import {
  buildBankDetailsReference,
  maskBankAccountNumber,
  validateEmployeeBankDetails,
} from '../services/disbursementProvider.js';
import { bsToAdPeriod, formatBsLabel } from '../services/nepaliCalendar.js';
import { recordPayment } from './payrollModel.js';

/**
 * Lists finalized payrolls eligible for disbursement (and optionally processing/failed/cancelled state),
 * with masked bank account numbers and server-side bank validation status.
 */
export async function listReadyForDisbursement({ bsMonth = null, bsYear = null } = {}) {
  const conditions = ["p.status = 'finalized'"];
  const params = [];

  if (bsMonth && bsYear) {
    const ad = bsToAdPeriod(bsYear, bsMonth);
    conditions.push(
      '((p.bs_month = ? AND p.bs_year = ?) OR (p.bs_month IS NULL AND p.pay_month = ? AND p.pay_year = ?))'
    );
    params.push(Number(bsMonth), Number(bsYear), ad.adMonth, ad.adYear);
  }

  const rows = queryAll(
    `SELECT p.id, p.employee_id, p.pay_month, p.pay_year, p.bs_month, p.bs_year,
            p.net_salary, p.gross_salary, p.status AS payroll_status, p.finalized_at,
            e.employee_code, e.first_name, e.last_name,
            e.bank_name, e.bank_branch, e.bank_account_number,
            d.name AS department_name, g.title AS designation_title,
            ps.id AS payslip_id, ps.payslip_number,
            (
              SELECT pay.id FROM payments pay WHERE pay.payroll_id = p.id LIMIT 1
            ) AS existing_payment_id,
            (
              SELECT dis.id FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_disbursement_id,
            (
              SELECT dis.status FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_disbursement_status,
            (
              SELECT dis.transaction_reference FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_transaction_reference,
            (
              SELECT dis.failure_reason FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_failure_reason,
            (
              SELECT dis.attempt_number FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_attempt_number,
            (
              SELECT et.status FROM esewa_transactions et WHERE et.payroll_id = p.id ORDER BY et.id DESC LIMIT 1
            ) AS latest_esewa_status
     FROM payroll p
     INNER JOIN employees e ON e.id = p.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     INNER JOIN designations g ON g.id = e.designation_id
     LEFT JOIN payslips ps ON ps.payroll_id = p.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY p.pay_year DESC, p.pay_month DESC, e.employee_code ASC`,
    params
  );

  return rows
    .filter((row) => !row.existing_payment_id)
    .map((row) => {
      const bankCheck = validateEmployeeBankDetails(row, 'bank_transfer');
      let disbursementStatus = 'finalized';
      if (row.latest_disbursement_status === 'processing') disbursementStatus = 'processing';
      else if (row.latest_disbursement_status === 'failed') disbursementStatus = 'failed';
      else if (row.latest_disbursement_status === 'cancelled') disbursementStatus = 'cancelled';
      else if (
        row.latest_esewa_status === 'failed' ||
        row.latest_esewa_status === 'verification_failed'
      ) {
        disbursementStatus = 'failed';
      } else if (row.latest_esewa_status === 'cancelled') {
        disbursementStatus = 'cancelled';
      }

      return {
        payroll_id: row.id,
        employee_id: row.employee_id,
        employee_code: row.employee_code,
        first_name: row.first_name,
        last_name: row.last_name,
        department_name: row.department_name,
        designation_title: row.designation_title,
        pay_month: row.pay_month,
        pay_year: row.pay_year,
        bs_month: row.bs_month,
        bs_year: row.bs_year,
        period_label: formatBsLabel(row.bs_year, row.bs_month, row.pay_year, row.pay_month),
        gross_salary: Number(row.gross_salary || 0),
        net_salary: Number(row.net_salary || 0),
        payroll_status: row.payroll_status,
        disbursement_status: disbursementStatus,
        bank_name: bankCheck.bankName,
        bank_branch: bankCheck.bankBranch,
        bank_account_masked: bankCheck.maskedAccount,
        bank_details_ref: bankCheck.bankDetailsRef,
        bank_valid: bankCheck.valid,
        bank_errors: bankCheck.errors,
        payslip_id: row.payslip_id,
        payslip_number: row.payslip_number,
        latest_disbursement_id: row.latest_disbursement_id || null,
        latest_transaction_reference: row.latest_transaction_reference || null,
        latest_failure_reason: row.latest_failure_reason || null,
        latest_attempt_number: Number(row.latest_attempt_number || 0),
        finalized_at: row.finalized_at,
      };
    });
}

/**
 * Returns disbursement history (always masking bank account numbers).
 * Also merges any legacy/direct payments (manual or eSewa) not yet mirrored in disbursements
 * so admins and employees see a single unified payment history.
 */
export async function listDisbursements({
  employeeId = null,
  status = null,
  batchId = null,
  search = '',
} = {}) {
  const disRows = queryAll(
    `SELECT dis.id, dis.batch_id, b.batch_reference,
            dis.payroll_id, dis.employee_id, dis.payment_id,
            dis.amount, dis.payment_method, dis.provider_name, dis.mode,
            dis.bank_name, dis.bank_branch, dis.bank_account_masked, dis.bank_details_ref,
            dis.transaction_reference, dis.provider_reference,
            dis.payment_date, dis.status, dis.failure_reason,
            dis.retry_of_id, dis.attempt_number, dis.settled_at,
            dis.created_at, dis.updated_at,
            p.pay_month, p.pay_year, p.bs_month, p.bs_year, p.status AS payroll_status,
            e.employee_code, e.first_name, e.last_name,
            d.name AS department_name,
            ps.id AS payslip_id, ps.payslip_number,
            u.email AS initiated_by_email,
            (
              SELECT pay.id FROM payments pay WHERE pay.payroll_id = dis.payroll_id LIMIT 1
            ) AS current_payment_id
     FROM disbursements dis
     INNER JOIN payroll p ON p.id = dis.payroll_id
     INNER JOIN employees e ON e.id = dis.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     LEFT JOIN disbursement_batches b ON b.id = dis.batch_id
     LEFT JOIN payslips ps ON ps.payroll_id = p.id
     LEFT JOIN users u ON u.id = dis.initiated_by
     ${employeeId ? 'WHERE dis.employee_id = ?' : ''}
     ORDER BY dis.id DESC`,
    employeeId ? [Number(employeeId)] : []
  );

  const normalizedDisbursements = disRows.map((row) => ({
    ...row,
    source: 'disbursement',
    period_label: formatBsLabel(row.bs_year, row.bs_month, row.pay_year, row.pay_month),
    can_retry:
      (row.status === 'failed' || row.status === 'cancelled') &&
      row.payroll_status === 'finalized' &&
      !row.current_payment_id,
    can_cancel: row.status === 'processing' && row.payroll_status === 'finalized' && !row.current_payment_id,
  }));

  // Include direct manual/eSewa payments that have no row in disbursements table
  const unlinkedPayments = queryAll(
    `SELECT pay.id AS payment_id, pay.payroll_id, pay.amount_paid AS amount,
            pay.payment_method, pay.transaction_reference, pay.payment_date,
            pay.created_at,
            p.pay_month, p.pay_year, p.bs_month, p.bs_year, p.status AS payroll_status,
            p.employee_id, e.employee_code, e.first_name, e.last_name,
            e.bank_name, e.bank_branch, e.bank_account_number,
            d.name AS department_name,
            ps.id AS payslip_id, ps.payslip_number,
            u.email AS initiated_by_email
     FROM payments pay
     INNER JOIN payroll p ON p.id = pay.payroll_id
     INNER JOIN employees e ON e.id = p.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     LEFT JOIN payslips ps ON ps.payroll_id = p.id
     LEFT JOIN users u ON u.id = pay.paid_by
     WHERE NOT EXISTS (
       SELECT 1 FROM disbursements dis WHERE dis.payment_id = pay.id OR (dis.payroll_id = pay.payroll_id AND dis.status = 'paid')
     )
     ${employeeId ? 'AND p.employee_id = ?' : ''}
     ORDER BY pay.id DESC`,
    employeeId ? [Number(employeeId)] : []
  ).map((pay) => ({
    id: -pay.payment_id,
    batch_id: null,
    batch_reference: null,
    payroll_id: pay.payroll_id,
    employee_id: pay.employee_id,
    payment_id: pay.payment_id,
    amount: Number(pay.amount || 0),
    payment_method: pay.payment_method,
    provider_name: pay.payment_method === 'esewa' ? 'eSewa ePay v2' : 'Manual Record',
    mode: pay.payment_method === 'esewa' ? 'simulated' : 'manual',
    bank_name: pay.bank_name || null,
    bank_branch: pay.bank_branch || null,
    bank_account_masked: maskBankAccountNumber(pay.bank_account_number) || null,
    bank_details_ref: buildBankDetailsReference({
      bankName: pay.bank_name,
      bankBranch: pay.bank_branch,
      bankAccountNumber: pay.bank_account_number,
    }),
    transaction_reference: pay.transaction_reference,
    provider_reference: pay.transaction_reference,
    payment_date: pay.payment_date,
    status: 'paid',
    failure_reason: null,
    retry_of_id: null,
    attempt_number: 1,
    settled_at: pay.created_at,
    created_at: pay.created_at,
    updated_at: pay.created_at,
    pay_month: pay.pay_month,
    pay_year: pay.pay_year,
    bs_month: pay.bs_month,
    bs_year: pay.bs_year,
    payroll_status: pay.payroll_status,
    employee_code: pay.employee_code,
    first_name: pay.first_name,
    last_name: pay.last_name,
    department_name: pay.department_name,
    payslip_id: pay.payslip_id,
    payslip_number: pay.payslip_number,
    initiated_by_email: pay.initiated_by_email,
    current_payment_id: pay.payment_id,
    source: 'direct_payment',
    period_label: formatBsLabel(pay.bs_year, pay.bs_month, pay.pay_year, pay.pay_month),
    can_retry: false,
    can_cancel: false,
  }));

  // Also include finalized unpaid payroll rows for employee view transparency when no attempts exist yet
  let combined = [...normalizedDisbursements, ...unlinkedPayments];

  if (status && status !== 'all') {
    combined = combined.filter((row) => row.status === status);
  }
  if (batchId) {
    combined = combined.filter((row) => Number(row.batch_id) === Number(batchId));
  }
  const q = String(search || '').trim().toLowerCase();
  if (q) {
    combined = combined.filter((row) => {
      return (
        `${row.first_name} ${row.last_name}`.toLowerCase().includes(q) ||
        String(row.employee_code || '').toLowerCase().includes(q) ||
        String(row.transaction_reference || '').toLowerCase().includes(q) ||
        String(row.batch_reference || '').toLowerCase().includes(q) ||
        String(row.bank_name || '').toLowerCase().includes(q)
      );
    });
  }

  combined.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || b.id - a.id);
  return combined;
}

/**
 * Returns the employee's own salary payment status overview combining finalized/paid payrolls
 * and latest disbursement attempt status. Strictly masks bank account numbers.
 */
export async function listEmployeeSalaryStatuses(employeeId) {
  const rows = queryAll(
    `SELECT p.id AS payroll_id, p.pay_month, p.pay_year, p.bs_month, p.bs_year,
            p.net_salary, p.gross_salary, p.status AS payroll_status, p.finalized_at,
            e.bank_name, e.bank_account_number,
            ps.id AS payslip_id, ps.payslip_number,
            pay.id AS payment_id, pay.payment_date AS paid_date,
            pay.transaction_reference AS paid_reference, pay.payment_method AS paid_method,
            (
              SELECT dis.status FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_dis_status,
            (
              SELECT dis.transaction_reference FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_dis_ref,
            (
              SELECT dis.payment_date FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_dis_date,
            (
              SELECT dis.payment_method FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_dis_method,
            (
              SELECT dis.failure_reason FROM disbursements dis WHERE dis.payroll_id = p.id ORDER BY dis.id DESC LIMIT 1
            ) AS latest_dis_reason
     FROM payroll p
     INNER JOIN employees e ON e.id = p.employee_id
     LEFT JOIN payslips ps ON ps.payroll_id = p.id
     LEFT JOIN payments pay ON pay.payroll_id = p.id
     WHERE p.employee_id = ? AND p.status IN ('finalized', 'paid')
     ORDER BY p.pay_year DESC, p.pay_month DESC, p.id DESC`,
    [Number(employeeId)]
  );

  return rows.map((row) => {
    const isPaid = row.payroll_status === 'paid' || Boolean(row.payment_id);
    let paymentStatus = 'finalized';
    if (isPaid) paymentStatus = 'paid';
    else if (row.latest_dis_status) paymentStatus = row.latest_dis_status;

    return {
      payroll_id: row.payroll_id,
      period_label: formatBsLabel(row.bs_year, row.bs_month, row.pay_year, row.pay_month),
      pay_month: row.pay_month,
      pay_year: row.pay_year,
      bs_month: row.bs_month,
      bs_year: row.bs_year,
      amount: Number(row.net_salary || 0),
      gross_salary: Number(row.gross_salary || 0),
      payment_status: paymentStatus,
      payment_date: row.paid_date || (paymentStatus === 'paid' ? row.latest_dis_date : row.latest_dis_date || null),
      payment_method: row.paid_method || row.latest_dis_method || null,
      transaction_reference: row.paid_reference || row.latest_dis_ref || null,
      failure_reason: isPaid ? null : row.latest_dis_reason || null,
      bank_name: row.bank_name || null,
      bank_account_masked: maskBankAccountNumber(row.bank_account_number) || null,
      payslip_id: row.payslip_id,
      payslip_number: row.payslip_number,
    };
  });
}

export async function listDisbursementBatches() {
  return queryAll(
    `SELECT b.*, u.email AS initiated_by_email
     FROM disbursement_batches b
     LEFT JOIN users u ON u.id = b.initiated_by
     ORDER BY b.id DESC`
  );
}

export function getPayrollCandidateForDisbursement({ tx, payrollId }) {
  return tx.queryOne(
    `SELECT p.id, p.employee_id, p.pay_month, p.pay_year, p.bs_month, p.bs_year,
            p.net_salary, p.gross_salary, p.status,
            e.user_id, e.employee_code, e.first_name, e.last_name,
            e.bank_name, e.bank_branch, e.bank_account_number
     FROM payroll p
     INNER JOIN employees e ON e.id = p.employee_id
     WHERE p.id = ?
     LIMIT 1`,
    [Number(payrollId)]
  );
}

export function getDisbursementById(id, queryOneFn = queryOne) {
  return queryOneFn(
    `SELECT dis.*, p.status AS payroll_status, p.pay_month, p.pay_year, p.bs_month, p.bs_year,
            e.user_id, e.employee_code, e.first_name, e.last_name,
            e.bank_name AS current_bank_name, e.bank_branch AS current_bank_branch,
            e.bank_account_number AS current_bank_account_number
     FROM disbursements dis
     INNER JOIN payroll p ON p.id = dis.payroll_id
     INNER JOIN employees e ON e.id = dis.employee_id
     WHERE dis.id = ?
     LIMIT 1`,
    [Number(id)]
  );
}

export function createDisbursementBatch({
  tx,
  batchReference,
  paymentMethod,
  providerName,
  mode,
  totalEmployees,
  totalAmount,
  initiatedBy,
}) {
  const res = tx.execute(
    `INSERT INTO disbursement_batches (
      batch_reference, payment_method, provider_name, mode,
      total_employees, total_amount, processing_count, status, initiated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'processing', ?)`,
    [
      batchReference,
      paymentMethod,
      providerName,
      mode,
      totalEmployees,
      Number(totalAmount),
      totalEmployees,
      initiatedBy,
    ]
  );
  return res.insertId;
}

export function recomputeBatchCounters({ tx, batchId }) {
  if (!batchId) return null;
  const counts = tx.queryOne(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END), 0) AS success_count,
       COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count,
       COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count,
       COALESCE(SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END), 0) AS processing_count
     FROM disbursements
     WHERE batch_id = ?`,
    [Number(batchId)]
  );

  const total = Number(counts?.total || 0);
  const successCount = Number(counts?.success_count || 0);
  const failedCount = Number(counts?.failed_count || 0);
  const cancelledCount = Number(counts?.cancelled_count || 0);
  const processingCount = Number(counts?.processing_count || 0);

  let status = 'processing';
  if (processingCount > 0) status = 'processing';
  else if (total > 0 && successCount === total) status = 'completed';
  else if (total > 0 && cancelledCount === total) status = 'cancelled';
  else if (successCount === 0 && (failedCount > 0 || cancelledCount > 0)) status = 'failed';
  else if (successCount > 0) status = 'partial';

  tx.execute(
    `UPDATE disbursement_batches
     SET success_count = ?, failed_count = ?, cancelled_count = ?, processing_count = ?,
         status = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [successCount, failedCount, cancelledCount, processingCount, status, Number(batchId)]
  );

  return { total, successCount, failedCount, cancelledCount, processingCount, status };
}

export function createProcessingDisbursement({
  tx,
  batchId = null,
  payrollId,
  employeeId,
  amount,
  paymentMethod,
  providerName,
  mode,
  bankName,
  bankBranch,
  bankAccountMasked,
  bankDetailsRef,
  transactionReference,
  paymentDate,
  retryOfId = null,
  attemptNumber = 1,
  initiatedBy,
}) {
  const res = tx.execute(
    `INSERT INTO disbursements (
      batch_id, payroll_id, employee_id, amount, payment_method,
      provider_name, mode, bank_name, bank_branch, bank_account_masked,
      bank_details_ref, transaction_reference, payment_date, status,
      retry_of_id, attempt_number, initiated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'processing', ?, ?, ?)`,
    [
      batchId,
      Number(payrollId),
      Number(employeeId),
      Number(amount),
      paymentMethod,
      providerName,
      mode,
      bankName,
      bankBranch,
      bankAccountMasked,
      bankDetailsRef,
      transactionReference,
      paymentDate,
      retryOfId,
      Number(attemptNumber || 1),
      Number(initiatedBy),
    ]
  );
  return res.insertId;
}

export async function settleDisbursementResult({
  tx,
  disbursementId,
  result,
  paymentDate,
  actorUserId,
}) {
  const row = getDisbursementById(disbursementId, tx.queryOne);
  if (!row) {
    const err = new Error('Disbursement record not found');
    err.status = 404;
    throw err;
  }

  const serializedRaw = result.rawResponse ? JSON.stringify(result.rawResponse) : null;

  if (result.status === 'paid') {
    const paymentRes = await recordPayment({
      tx,
      payrollId: row.payroll_id,
      paymentMethod: row.payment_method,
      transactionReference: row.transaction_reference,
      paymentDate: paymentDate || row.payment_date,
      paidByUserId: actorUserId,
    });

    tx.execute(
      `UPDATE disbursements
       SET status = 'paid',
           payment_id = ?,
           provider_reference = ?,
           provider_name = ?,
           failure_reason = NULL,
           raw_response = ?,
           settled_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`,
      [
        paymentRes.paymentId,
        result.providerReference || row.transaction_reference,
        result.providerName || row.provider_name,
        serializedRaw,
        disbursementId,
      ]
    );

    if (row.batch_id) {
      recomputeBatchCounters({ tx, batchId: row.batch_id });
    }

    return {
      status: 'paid',
      disbursementId,
      paymentId: paymentRes.paymentId,
      payrollId: row.payroll_id,
      employeeId: row.employee_id,
      userId: paymentRes.userId,
      amountPaid: Number(paymentRes.amountPaid),
      payMonth: paymentRes.payMonth,
      payYear: paymentRes.payYear,
      bsMonth: row.bs_month,
      bsYear: row.bs_year,
      transactionReference: row.transaction_reference,
      providerReference: result.providerReference || row.transaction_reference,
    };
  }

  const nextStatus =
    result.status === 'cancelled'
      ? 'cancelled'
      : result.status === 'processing'
        ? 'processing'
        : 'failed';

  tx.execute(
    `UPDATE disbursements
     SET status = ?,
         provider_reference = COALESCE(?, provider_reference),
         provider_name = ?,
         failure_reason = ?,
         raw_response = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [
      nextStatus,
      result.providerReference || null,
      result.providerName || row.provider_name,
      result.failureReason || null,
      serializedRaw,
      disbursementId,
    ]
  );

  if (row.batch_id) {
    recomputeBatchCounters({ tx, batchId: row.batch_id });
  }

  return {
    status: nextStatus,
    disbursementId,
    paymentId: null,
    payrollId: row.payroll_id,
    employeeId: row.employee_id,
    userId: row.user_id || null,
    amountPaid: Number(row.amount),
    payMonth: row.pay_month,
    payYear: row.pay_year,
    bsMonth: row.bs_month,
    bsYear: row.bs_year,
    transactionReference: row.transaction_reference,
    failureReason: result.failureReason || null,
  };
}

export function getNextAttemptNumber(tx, payrollId) {
  const row = tx.queryOne(
    'SELECT COALESCE(MAX(attempt_number), 0) AS max_attempt FROM disbursements WHERE payroll_id = ?',
    [Number(payrollId)]
  );
  return Number(row?.max_attempt || 0) + 1;
}
