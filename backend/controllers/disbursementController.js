import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  createDisbursementBatch,
  createProcessingDisbursement,
  getDisbursementById,
  getNextAttemptNumber,
  getPayrollCandidateForDisbursement,
  listDisbursementBatches,
  listDisbursements,
  listEmployeeSalaryStatuses,
  listReadyForDisbursement,
  recomputeBatchCounters,
  settleDisbursementResult,
} from '../models/disbursementModel.js';
import { logAudit } from '../services/auditService.js';
import {
  executeProviderDisbursement,
  generateBatchReference,
  generateTransactionReference,
  getDisbursementProviderConfig,
  getPublicDisbursementConfig,
  validateEmployeeBankDetails,
} from '../services/disbursementProvider.js';
import { formatBsLabel } from '../services/nepaliCalendar.js';
import { createNotification } from '../services/notificationService.js';

const paymentMethodSchema = z.enum(['bank_transfer', 'cheque', 'cash']).default('bank_transfer');
const simulateOutcomeSchema = z
  .enum(['success', 'failed', 'cancelled', 'processing'])
  .default('success');

const initiateSchema = z.object({
  payrollId: z.coerce.number().int().positive(),
  paymentMethod: paymentMethodSchema,
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  simulateOutcome: simulateOutcomeSchema.optional(),
});

const bulkSchema = z.object({
  payrollIds: z.array(z.coerce.number().int().positive()).min(1),
  paymentMethod: paymentMethodSchema,
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  simulateOutcome: simulateOutcomeSchema.optional(),
});

const retrySchema = z.object({
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  simulateOutcome: simulateOutcomeSchema.optional(),
});

async function prepareAttemptInTx({
  tx,
  payrollId,
  batchId = null,
  paymentMethod,
  paymentDate,
  retryOfId = null,
  actorUserId,
  providerCfg,
}) {
  const payroll = getPayrollCandidateForDisbursement({ tx, payrollId });
  if (!payroll) {
    throw new HttpError(404, `Payroll #${payrollId} not found`);
  }
  if (payroll.status !== 'finalized') {
    throw new HttpError(
      409,
      payroll.status === 'paid'
        ? `Salary for ${payroll.first_name} ${payroll.last_name} has already been paid`
        : `Payroll for ${payroll.first_name} ${payroll.last_name} must be finalized before disbursement`
    );
  }
  if (Number(payroll.net_salary) <= 0) {
    throw new HttpError(
      400,
      `Net salary for ${payroll.first_name} ${payroll.last_name} must be greater than zero`
    );
  }

  const existingPayment = tx.queryOne(
    'SELECT id FROM payments WHERE payroll_id = ? LIMIT 1',
    [payrollId]
  );
  if (existingPayment) {
    throw new HttpError(
      409,
      `Salary for ${payroll.first_name} ${payroll.last_name} already has a recorded payment`
    );
  }

  const activeAttempt = tx.queryOne(
    "SELECT id, status FROM disbursements WHERE payroll_id = ? AND status IN ('processing', 'paid') LIMIT 1",
    [payrollId]
  );
  if (activeAttempt) {
    throw new HttpError(
      409,
      activeAttempt.status === 'paid'
        ? `Salary for ${payroll.first_name} ${payroll.last_name} has already been disbursed`
        : `A disbursement for ${payroll.first_name} ${payroll.last_name} is already processing`
    );
  }

  const bankCheck = validateEmployeeBankDetails(payroll, paymentMethod);
  if (!bankCheck.valid) {
    throw new HttpError(
      400,
      `Invalid bank details for ${payroll.first_name} ${payroll.last_name} (${payroll.employee_code}): ${bankCheck.errors.join(', ')}.`
    );
  }

  const transactionReference = generateTransactionReference(payrollId);
  const attemptNumber = getNextAttemptNumber(tx, payrollId);

  const disbursementId = createProcessingDisbursement({
    tx,
    batchId,
    payrollId,
    employeeId: payroll.employee_id,
    amount: Number(payroll.net_salary),
    paymentMethod,
    providerName: providerCfg.providerName,
    mode: providerCfg.mode,
    bankName: bankCheck.bankName,
    bankBranch: bankCheck.bankBranch,
    bankAccountMasked: bankCheck.maskedAccount,
    bankDetailsRef: bankCheck.bankDetailsRef,
    transactionReference,
    paymentDate,
    retryOfId,
    attemptNumber,
    initiatedBy: actorUserId,
  });

  await logAudit({
    userId: actorUserId,
    action: retryOfId ? 'DISBURSEMENT_RETRY_INITIATED' : 'DISBURSEMENT_INITIATED',
    entityName: 'disbursements',
    entityId: disbursementId,
    details: {
      payrollId,
      batchId,
      employeeCode: payroll.employee_code,
      amount: Number(payroll.net_salary),
      paymentMethod,
      mode: providerCfg.mode,
      transactionReference,
      bankDetailsRef: bankCheck.bankDetailsRef,
      attemptNumber,
      retryOfId,
    },
    tx,
  });

  return {
    disbursementId,
    payrollId,
    employeeId: payroll.employee_id,
    employeeCode: payroll.employee_code,
    employeeName: `${payroll.first_name} ${payroll.last_name}`.trim(),
    bankName: bankCheck.bankName,
    bankAccountNumber: payroll.bank_account_number,
    bankAccountMasked: bankCheck.maskedAccount,
    amount: Number(payroll.net_salary),
    paymentMethod,
    paymentDate,
    transactionReference,
    attemptNumber,
    periodLabel: formatBsLabel(payroll.bs_year, payroll.bs_month, payroll.pay_year, payroll.pay_month),
  };
}

async function finalizeAttemptWithAudit({ attempt, result, actorUserId }) {
  return withTransaction(async (tx) => {
    const settled = await settleDisbursementResult({
      tx,
      disbursementId: attempt.disbursementId,
      result,
      paymentDate: attempt.paymentDate,
      actorUserId,
    });

    const auditAction =
      settled.status === 'paid'
        ? 'DISBURSEMENT_PAID'
        : settled.status === 'cancelled'
          ? 'DISBURSEMENT_CANCELLED'
          : settled.status === 'processing'
            ? 'DISBURSEMENT_PROCESSING'
            : 'DISBURSEMENT_FAILED';

    await logAudit({
      userId: actorUserId,
      action: auditAction,
      entityName: 'disbursements',
      entityId: settled.disbursementId,
      details: {
        payrollId: settled.payrollId,
        employeeId: settled.employeeId,
        paymentId: settled.paymentId,
        transactionReference: settled.transactionReference,
        providerReference: settled.providerReference || null,
        amount: settled.amountPaid,
        mode: result.mode,
        failureReason: settled.failureReason || null,
      },
      tx,
    });

    if (settled.userId) {
      const periodLabel = formatBsLabel(
        settled.bsYear,
        settled.bsMonth,
        settled.payYear,
        settled.payMonth
      );
      if (settled.status === 'paid') {
        createNotification({
          userId: settled.userId,
          title: 'Salary Disbursed',
          message: `NPR ${settled.amountPaid.toLocaleString()} for ${periodLabel} has been paid (Ref: ${settled.transactionReference}).`,
          category: 'payment',
          entityType: 'disbursements',
          entityId: settled.disbursementId,
          createdBy: actorUserId,
          tx,
        });
      } else if (settled.status === 'failed') {
        createNotification({
          userId: settled.userId,
          title: 'Salary Disbursement Delayed',
          message: `A salary transfer for ${periodLabel} did not complete (Ref: ${settled.transactionReference}). HR will retry shortly.`,
          category: 'payment',
          entityType: 'disbursements',
          entityId: settled.disbursementId,
          createdBy: actorUserId,
          tx,
        });
      }
    }

    return settled;
  });
}

export async function getDisbursementConfig(_req, res, next) {
  try {
    res.json({ config: getPublicDisbursementConfig() });
  } catch (err) {
    next(err);
  }
}

export async function getReadyDisbursements(req, res, next) {
  try {
    const bsMonth = req.query.bsMonth ? Number(req.query.bsMonth) : null;
    const bsYear = req.query.bsYear ? Number(req.query.bsYear) : null;
    const items = await listReadyForDisbursement({ bsMonth, bsYear });
    res.json({ items, config: getPublicDisbursementConfig() });
  } catch (err) {
    next(err);
  }
}

export async function getDisbursements(req, res, next) {
  try {
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : null;
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const disbursements = await listDisbursements({ employeeId, status, batchId, search });
    const employeeStatuses =
      req.user.role === 'employee' && req.user.employeeId
        ? await listEmployeeSalaryStatuses(req.user.employeeId)
        : undefined;

    res.json({
      disbursements,
      ...(employeeStatuses ? { salaryStatuses: employeeStatuses } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function getDisbursementBatches(_req, res, next) {
  try {
    const batches = await listDisbursementBatches();
    res.json({ batches });
  } catch (err) {
    next(err);
  }
}

export async function postInitiateDisbursement(req, res, next) {
  try {
    const parsed = initiateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid disbursement input');
    }

    const providerCfg = getDisbursementProviderConfig();
    const { payrollId, paymentMethod, paymentDate, simulateOutcome } = parsed.data;

    // Phase 1: Atomically validate, lock as 'processing', and record audit trail
    const attempt = await withTransaction(async (tx) =>
      prepareAttemptInTx({
        tx,
        payrollId,
        paymentMethod,
        paymentDate,
        actorUserId: req.user.userId,
        providerCfg,
      })
    );

    // Phase 2: Invoke payment provider outside DB lock; never mark paid before response
    const providerResult = await executeProviderDisbursement({
      transactionReference: attempt.transactionReference,
      amount: attempt.amount,
      paymentMethod: attempt.paymentMethod,
      bankName: attempt.bankName,
      bankAccountNumber: attempt.bankAccountNumber,
      bankAccountMasked: attempt.bankAccountMasked,
      employeeCode: attempt.employeeCode,
      employeeName: attempt.employeeName,
      paymentDate: attempt.paymentDate,
      simulateOutcome: providerCfg.isSimulated ? simulateOutcome || 'success' : undefined,
    });

    // Phase 3: Atomically settle based strictly on provider response
    const settled = await finalizeAttemptWithAudit({
      attempt,
      result: providerResult,
      actorUserId: req.user.userId,
    });

    res.status(settled.status === 'failed' ? 200 : 201).json({
      disbursement: {
        id: settled.disbursementId,
        payrollId: settled.payrollId,
        paymentId: settled.paymentId,
        transactionReference: settled.transactionReference,
        status: settled.status,
        amount: settled.amountPaid,
        mode: providerResult.mode,
        failureReason: settled.failureReason || null,
      },
      message:
        settled.status === 'paid'
          ? `Salary disbursed successfully (${settled.transactionReference}).`
          : settled.status === 'processing'
            ? `Disbursement submitted and is processing (${settled.transactionReference}).`
            : settled.status === 'cancelled'
              ? `Disbursement cancelled before settlement (${settled.transactionReference}).`
              : `Disbursement failed: ${settled.failureReason || 'Bank rejected transaction'}. You may retry safely.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function postBulkDisbursement(req, res, next) {
  try {
    const parsed = bulkSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid bulk disbursement input');
    }

    const uniquePayrollIds = Array.from(new Set(parsed.data.payrollIds));
    const providerCfg = getDisbursementProviderConfig();
    const { paymentMethod, paymentDate, simulateOutcome } = parsed.data;
    const batchReference = generateBatchReference();

    // Phase 1: Validate every selected employee and create batch + processing rows atomically
    const { batchId, attempts, skipped } = await withTransaction(async (tx) => {
      const prepared = [];
      const skippedItems = [];
      let totalAmount = 0;

      for (const pid of uniquePayrollIds) {
        try {
          const p = getPayrollCandidateForDisbursement({ tx, payrollId: pid });
          if (!p) {
            skippedItems.push({ payrollId: pid, reason: 'Payroll record not found' });
            continue;
          }
          if (p.status !== 'finalized') {
            skippedItems.push({
              payrollId: pid,
              employeeName: `${p.first_name} ${p.last_name}`,
              reason: p.status === 'paid' ? 'Already paid' : 'Not finalized',
            });
            continue;
          }
          const existingPay = tx.queryOne('SELECT id FROM payments WHERE payroll_id = ? LIMIT 1', [pid]);
          if (existingPay) {
            skippedItems.push({
              payrollId: pid,
              employeeName: `${p.first_name} ${p.last_name}`,
              reason: 'Already paid',
            });
            continue;
          }
          const activeDis = tx.queryOne(
            "SELECT status FROM disbursements WHERE payroll_id = ? AND status IN ('processing', 'paid') LIMIT 1",
            [pid]
          );
          if (activeDis) {
            skippedItems.push({
              payrollId: pid,
              employeeName: `${p.first_name} ${p.last_name}`,
              reason: activeDis.status === 'paid' ? 'Already paid' : 'Already processing',
            });
            continue;
          }
          const bankCheck = validateEmployeeBankDetails(p, paymentMethod);
          if (!bankCheck.valid) {
            skippedItems.push({
              payrollId: pid,
              employeeName: `${p.first_name} ${p.last_name}`,
              reason: bankCheck.errors.join(', '),
            });
            continue;
          }
          totalAmount += Number(p.net_salary || 0);
          prepared.push(pid);
        } catch (err) {
          skippedItems.push({ payrollId: pid, reason: err.message || 'Validation failed' });
        }
      }

      if (prepared.length === 0) {
        throw new HttpError(
          400,
          skippedItems[0]?.reason || 'None of the selected finalized employees are eligible for disbursement'
        );
      }

      const newBatchId = createDisbursementBatch({
        tx,
        batchReference,
        paymentMethod,
        providerName: providerCfg.providerName,
        mode: providerCfg.mode,
        totalEmployees: prepared.length,
        totalAmount: Number(totalAmount.toFixed(2)),
        initiatedBy: req.user.userId,
      });

      const createdAttempts = [];
      for (const pid of prepared) {
        const att = await prepareAttemptInTx({
          tx,
          payrollId: pid,
          batchId: newBatchId,
          paymentMethod,
          paymentDate,
          actorUserId: req.user.userId,
          providerCfg,
        });
        createdAttempts.push(att);
      }

      await logAudit({
        userId: req.user.userId,
        action: 'DISBURSEMENT_BATCH_INITIATED',
        entityName: 'disbursement_batches',
        entityId: newBatchId,
        details: {
          batchReference,
          paymentMethod,
          mode: providerCfg.mode,
          eligibleCount: prepared.length,
          skippedCount: skippedItems.length,
          totalAmount: Number(totalAmount.toFixed(2)),
        },
        tx,
      });

      return { batchId: newBatchId, attempts: createdAttempts, skipped: skippedItems };
    });

    // Phase 2 & 3: Execute each transfer through the payment service layer and settle atomically
    const results = [];
    for (const attempt of attempts) {
      const providerResult = await executeProviderDisbursement({
        transactionReference: attempt.transactionReference,
        amount: attempt.amount,
        paymentMethod: attempt.paymentMethod,
        bankName: attempt.bankName,
        bankAccountNumber: attempt.bankAccountNumber,
        bankAccountMasked: attempt.bankAccountMasked,
        employeeCode: attempt.employeeCode,
        employeeName: attempt.employeeName,
        paymentDate: attempt.paymentDate,
        simulateOutcome: providerCfg.isSimulated ? simulateOutcome || 'success' : undefined,
      });

      const settled = await finalizeAttemptWithAudit({
        attempt,
        result: providerResult,
        actorUserId: req.user.userId,
      });
      results.push({
        disbursementId: settled.disbursementId,
        payrollId: settled.payrollId,
        employeeName: attempt.employeeName,
        employeeCode: attempt.employeeCode,
        amount: attempt.amount,
        transactionReference: settled.transactionReference,
        status: settled.status,
        failureReason: settled.failureReason || null,
      });
    }

    const successCount = results.filter((r) => r.status === 'paid').length;
    const failedCount = results.filter((r) => r.status === 'failed').length;
    const cancelledCount = results.filter((r) => r.status === 'cancelled').length;
    const processingCount = results.filter((r) => r.status === 'processing').length;

    res.status(201).json({
      batchId,
      batchReference,
      mode: providerCfg.mode,
      summary: {
        processed: results.length,
        successCount,
        failedCount,
        cancelledCount,
        processingCount,
        skippedCount: skipped.length,
      },
      results,
      skipped,
      message: `Batch ${batchReference}: ${successCount} paid, ${failedCount} failed, ${cancelledCount} cancelled, ${processingCount} processing${skipped.length ? `, ${skipped.length} skipped` : ''}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function postRetryDisbursement(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid disbursement ID');
    }
    const parsed = retrySchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid retry input');
    }

    const original = getDisbursementById(id);
    if (!original) {
      throw new HttpError(404, 'Disbursement record not found');
    }
    if (original.status !== 'failed' && original.status !== 'cancelled') {
      throw new HttpError(409, 'Only failed or cancelled disbursements can be retried');
    }

    const providerCfg = getDisbursementProviderConfig();
    const paymentDate = parsed.data.paymentDate || new Date().toISOString().slice(0, 10);

    const attempt = await withTransaction(async (tx) =>
      prepareAttemptInTx({
        tx,
        payrollId: original.payroll_id,
        paymentMethod: original.payment_method === 'esewa' ? 'bank_transfer' : original.payment_method,
        paymentDate,
        retryOfId: original.id,
        actorUserId: req.user.userId,
        providerCfg,
      })
    );

    const providerResult = await executeProviderDisbursement({
      transactionReference: attempt.transactionReference,
      amount: attempt.amount,
      paymentMethod: attempt.paymentMethod,
      bankName: attempt.bankName,
      bankAccountNumber: attempt.bankAccountNumber,
      bankAccountMasked: attempt.bankAccountMasked,
      employeeCode: attempt.employeeCode,
      employeeName: attempt.employeeName,
      paymentDate: attempt.paymentDate,
      simulateOutcome: providerCfg.isSimulated ? parsed.data.simulateOutcome || 'success' : undefined,
    });

    const settled = await finalizeAttemptWithAudit({
      attempt,
      result: providerResult,
      actorUserId: req.user.userId,
    });

    res.status(201).json({
      disbursement: {
        id: settled.disbursementId,
        payrollId: settled.payrollId,
        transactionReference: settled.transactionReference,
        status: settled.status,
        failureReason: settled.failureReason || null,
      },
      message:
        settled.status === 'paid'
          ? `Retry succeeded and salary is now marked paid (${settled.transactionReference}).`
          : `Retry finished with status "${settled.status}" (${settled.transactionReference}).`,
    });
  } catch (err) {
    next(err);
  }
}

export async function postCancelDisbursement(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid disbursement ID');
    }

    const updated = await withTransaction(async (tx) => {
      const row = getDisbursementById(id, tx.queryOne);
      if (!row) {
        throw new HttpError(404, 'Disbursement record not found');
      }
      if (row.status !== 'processing') {
        throw new HttpError(409, 'Only processing disbursements can be cancelled');
      }
      tx.execute(
        `UPDATE disbursements
         SET status = 'cancelled',
             failure_reason = 'Cancelled by administrator before settlement.',
             updated_at = datetime('now')
         WHERE id = ? AND status = 'processing'`,
        [id]
      );
      if (row.batch_id) {
        recomputeBatchCounters({ tx, batchId: row.batch_id });
      }
      await logAudit({
        userId: req.user.userId,
        action: 'DISBURSEMENT_CANCELLED',
        entityName: 'disbursements',
        entityId: id,
        details: {
          payrollId: row.payroll_id,
          transactionReference: row.transaction_reference,
          amount: Number(row.amount),
        },
        tx,
      });
      return row;
    });

    res.json({
      message: `Disbursement ${updated.transaction_reference} cancelled. The salary remains finalized and unpaid.`,
    });
  } catch (err) {
    next(err);
  }
}
