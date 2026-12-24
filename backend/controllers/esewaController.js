import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  createEsewaTransaction,
  getEsewaTransactionByUuid,
  getPayrollForEsewaPayment,
  recordPayment,
  updateEsewaTransactionStatus,
} from '../models/payrollModel.js';
import { logAudit } from '../services/auditService.js';
import {
  amountsMatch,
  buildInitiationSignature,
  decodeEsewaCallbackData,
  formatEsewaAmount,
  generateTransactionUuid,
  getEsewaConfig,
  renderEsewaCallbackHtml,
  resolveCallbackBaseUrl,
  verifyEsewaResponseSignature,
  verifyEsewaTransactionStatus,
} from '../services/esewaService.js';
import { createNotification } from '../services/notificationService.js';

const initiateSchema = z.object({
  payrollId: z.coerce.number().int().positive(),
});

export async function initiateEsewaPayment(req, res, next) {
  try {
    const parsed = initiateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Valid payrollId is required');
    }

    const config = getEsewaConfig();
    const callbackBaseUrl = resolveCallbackBaseUrl(req, config.callbackBaseUrl);
    const { payrollId } = parsed.data;

    const initiation = await withTransaction(async (tx) => {
      const payroll = getPayrollForEsewaPayment({ tx, payrollId });
      if (!payroll) {
        throw new HttpError(404, 'Payroll record not found');
      }
      if (payroll.status !== 'finalized') {
        throw new HttpError(
          409,
          payroll.status === 'paid'
            ? 'This salary has already been paid'
            : 'Only finalized salaries can be paid with eSewa'
        );
      }

      const existingPayment = tx.queryOne(
        'SELECT id FROM payments WHERE payroll_id = ? LIMIT 1',
        [payrollId]
      );
      if (existingPayment) {
        throw new HttpError(409, 'This salary already has a recorded payment');
      }

      const existingComplete = tx.queryOne(
        "SELECT id FROM esewa_transactions WHERE payroll_id = ? AND status = 'complete' LIMIT 1",
        [payrollId]
      );
      if (existingComplete) {
        throw new HttpError(409, 'This salary has already been paid via eSewa');
      }

      // Amount always comes from the database, never from the browser
      const totalAmount = formatEsewaAmount(payroll.net_salary);
      const transactionUuid = generateTransactionUuid(payrollId);
      const { signedFieldNames, signature } = buildInitiationSignature({
        totalAmount,
        transactionUuid,
        productCode: config.productCode,
        secretKey: config.secretKey,
      });

      const esewaTxId = createEsewaTransaction({
        tx,
        payrollId,
        transactionUuid,
        productCode: config.productCode,
        expectedAmount: Number(totalAmount),
        initiatedByUserId: req.user.userId,
      });

      await logAudit({
        userId: req.user.userId,
        action: 'ESEWA_PAYMENT_INITIATED',
        entityName: 'esewa_transactions',
        entityId: esewaTxId,
        details: {
          payrollId,
          transactionUuid,
          amount: totalAmount,
          productCode: config.productCode,
          testMode: config.isTestMode,
        },
        tx,
      });

      const successUrl = `${callbackBaseUrl}/api/payments/esewa/success`;
      const failureUrl = `${callbackBaseUrl}/api/payments/esewa/failure?tx=${encodeURIComponent(transactionUuid)}`;

      return {
        esewaTxId,
        transactionUuid,
        totalAmount,
        employeeName: `${payroll.first_name} ${payroll.last_name}`.trim(),
        employeeCode: payroll.employee_code,
        fields: {
          amount: totalAmount,
          tax_amount: '0',
          total_amount: totalAmount,
          transaction_uuid: transactionUuid,
          product_code: config.productCode,
          product_service_charge: '0',
          product_delivery_charge: '0',
          success_url: successUrl,
          failure_url: failureUrl,
          signed_field_names: signedFieldNames,
          signature,
        },
      };
    });

    res.status(201).json({
      testMode: config.isTestMode,
      formUrl: config.formUrl,
      transactionUuid: initiation.transactionUuid,
      payrollId,
      amount: initiation.totalAmount,
      employeeName: initiation.employeeName,
      employeeCode: initiation.employeeCode,
      fields: initiation.fields,
    });
  } catch (err) {
    next(err);
  }
}

export async function handleEsewaSuccess(req, res) {
  let config;
  try {
    config = getEsewaConfig();
  } catch (err) {
    return res.status(503).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'eSewa Configuration Missing',
        message: err.message || 'eSewa Test Mode is not configured on the server.',
        postMessagePayload: { type: 'esewa-payment-finished', status: 'error' },
      })
    );
  }

  let decoded;
  try {
    decoded = decodeEsewaCallbackData(req.query?.data);
  } catch {
    return res.status(400).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'Invalid Payment Response',
        message: 'The response from eSewa could not be decoded. No salary was marked as paid.',
        postMessagePayload: { type: 'esewa-payment-finished', status: 'failed' },
      })
    );
  }

  const transactionUuid = String(decoded.transaction_uuid || '').trim();
  if (!transactionUuid) {
    return res.status(400).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'Missing Transaction Reference',
        message: 'The eSewa callback did not contain a valid transaction ID.',
        postMessagePayload: { type: 'esewa-payment-finished', status: 'failed' },
      })
    );
  }

  const txRow = getEsewaTransactionByUuid(transactionUuid);
  if (!txRow) {
    return res.status(404).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'Transaction Not Found',
        message: 'No matching eSewa transaction was found in SalaryAll. No salary was marked as paid.',
        details: [{ label: 'Transaction UUID', value: transactionUuid }],
        postMessagePayload: { type: 'esewa-payment-finished', status: 'failed', transactionUuid },
      })
    );
  }

  // Idempotent return if user refreshes the success page after completion
  if (txRow.status === 'complete') {
    return res.status(200).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'success',
        title: 'Payment Already Verified',
        message: 'This eSewa test payment has already been verified and recorded as paid.',
        details: [
          { label: 'Employee', value: `${txRow.first_name} ${txRow.last_name}` },
          { label: 'Amount', value: `NPR ${formatEsewaAmount(txRow.expected_amount)}` },
          { label: 'Reference', value: txRow.ref_id || txRow.transaction_uuid },
          { label: 'Transaction UUID', value: txRow.transaction_uuid },
        ],
        postMessagePayload: {
          type: 'esewa-payment-finished',
          status: 'complete',
          transactionUuid: txRow.transaction_uuid,
          payrollId: txRow.payroll_id,
        },
      })
    );
  }

  // 1. Verify HMAC-SHA256 signature from eSewa callback
  const sigCheck = verifyEsewaResponseSignature(decoded, config.secretKey);
  if (!sigCheck.valid) {
    if (txRow.status === 'pending') {
      updateEsewaTransactionStatus({
        transactionUuid,
        status: 'verification_failed',
        esewaStatus: String(decoded.status || 'INVALID_SIGNATURE'),
        rawResponse: { callback: decoded, verificationError: sigCheck.reason },
      });
    }
    await logAudit({
      userId: txRow.initiated_by,
      action: 'ESEWA_SIGNATURE_INVALID',
      entityName: 'esewa_transactions',
      entityId: txRow.id,
      details: { transactionUuid, reason: sigCheck.reason },
    });
    return res.status(400).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'Signature Verification Failed',
        message: 'The eSewa response signature could not be verified. No salary was marked as paid.',
        details: [{ label: 'Transaction UUID', value: transactionUuid }],
        postMessagePayload: { type: 'esewa-payment-finished', status: 'verification_failed', transactionUuid },
      })
    );
  }

  // 2. Match product code & exact amount against the database record
  const productMatches = String(decoded.product_code || '') === String(txRow.product_code);
  const callbackAmountMatches = amountsMatch(decoded.total_amount, txRow.expected_amount);
  const callbackStatus = String(decoded.status || '').toUpperCase();

  if (!productMatches || !callbackAmountMatches) {
    if (txRow.status === 'pending') {
      updateEsewaTransactionStatus({
        transactionUuid,
        status: 'verification_failed',
        esewaStatus: callbackStatus || 'AMOUNT_MISMATCH',
        rawResponse: { callback: decoded, productMatches, callbackAmountMatches },
      });
    }
    await logAudit({
      userId: txRow.initiated_by,
      action: 'ESEWA_AMOUNT_MISMATCH',
      entityName: 'esewa_transactions',
      entityId: txRow.id,
      details: {
        transactionUuid,
        expectedAmount: txRow.expected_amount,
        receivedAmount: decoded.total_amount,
        expectedProduct: txRow.product_code,
        receivedProduct: decoded.product_code,
      },
    });
    return res.status(400).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'Payment Details Mismatch',
        message: 'The transaction amount or product code did not match the payroll record. No salary was marked as paid.',
        details: [{ label: 'Transaction UUID', value: transactionUuid }],
        postMessagePayload: { type: 'esewa-payment-finished', status: 'verification_failed', transactionUuid },
      })
    );
  }

  if (callbackStatus !== 'COMPLETE') {
    const mappedStatus =
      callbackStatus.includes('CANCEL') ? 'cancelled' : 'failed';
    if (txRow.status === 'pending') {
      updateEsewaTransactionStatus({
        transactionUuid,
        status: mappedStatus,
        refId: decoded.transaction_code || null,
        esewaStatus: callbackStatus || 'INCOMPLETE',
        rawResponse: { callback: decoded },
      });
    }
    return res.status(400).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'warning',
        title: 'Payment Not Completed',
        message: `eSewa returned status "${callbackStatus || 'UNKNOWN'}". No salary was marked as paid.`,
        details: [{ label: 'Transaction UUID', value: transactionUuid }],
        postMessagePayload: { type: 'esewa-payment-finished', status: mappedStatus, transactionUuid },
      })
    );
  }

  // 3. Call eSewa Transaction Status API independently before marking salary paid
  let statusCheck;
  try {
    statusCheck = await verifyEsewaTransactionStatus({
      statusUrl: config.statusUrl,
      productCode: txRow.product_code,
      totalAmount: formatEsewaAmount(txRow.expected_amount),
      transactionUuid: txRow.transaction_uuid,
    });
  } catch (err) {
    return res.status(502).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'warning',
        title: 'Could Not Confirm With eSewa',
        message: `${err.message || 'eSewa status check failed.'} Because confirmation was incomplete, the salary has not been marked as paid yet.`,
        details: [{ label: 'Transaction UUID', value: transactionUuid }],
        postMessagePayload: { type: 'esewa-payment-finished', status: 'verification_failed', transactionUuid },
      })
    );
  }

  const remoteStatus = String(statusCheck.status || '').toUpperCase();
  const remoteUuidMatches = String(statusCheck.transaction_uuid || '') === txRow.transaction_uuid;
  const remoteProductMatches = String(statusCheck.product_code || '') === txRow.product_code;
  const remoteAmountMatches = amountsMatch(statusCheck.total_amount, txRow.expected_amount);

  if (remoteStatus !== 'COMPLETE' || !remoteUuidMatches || !remoteProductMatches || !remoteAmountMatches) {
    if (txRow.status === 'pending') {
      updateEsewaTransactionStatus({
        transactionUuid,
        status: remoteStatus === 'COMPLETE' ? 'verification_failed' : 'failed',
        refId: statusCheck.ref_id || decoded.transaction_code || null,
        esewaStatus: remoteStatus || 'UNVERIFIED',
        rawResponse: { callback: decoded, statusCheck },
      });
    }
    return res.status(400).type('html').send(
      renderEsewaCallbackHtml({
        tone: 'error',
        title: 'Payment Verification Failed',
        message: `eSewa status check returned "${remoteStatus || 'UNKNOWN'}" or mismatched details. The salary was not marked as paid.`,
        details: [{ label: 'Transaction UUID', value: transactionUuid }],
        postMessagePayload: { type: 'esewa-payment-finished', status: 'failed', transactionUuid },
      })
    );
  }

  // 4. Atomically record payment and mark payroll as paid
  const refId = String(statusCheck.ref_id || decoded.transaction_code || transactionUuid).trim();
  const paymentDate = new Date().toISOString().slice(0, 10);

  let completionResult;
  try {
    completionResult = await withTransaction(async (tx) => {
      const latestTx = getEsewaTransactionByUuid(transactionUuid, tx.queryOne);
      if (!latestTx) {
        throw new HttpError(404, 'Transaction not found');
      }
      if (latestTx.status === 'complete') {
        return { alreadyPaid: true, latestTx };
      }

      const payrollCheck = tx.queryOne('SELECT status FROM payroll WHERE id = ? LIMIT 1', [
        latestTx.payroll_id,
      ]);
      const existingPayment = tx.queryOne(
        'SELECT id FROM payments WHERE payroll_id = ? LIMIT 1',
        [latestTx.payroll_id]
      );
      if (!payrollCheck || payrollCheck.status !== 'finalized' || existingPayment) {
        updateEsewaTransactionStatus({
          tx,
          transactionUuid,
          status: 'verification_failed',
          refId,
          esewaStatus: remoteStatus,
          rawResponse: { callback: decoded, statusCheck, conflict: 'Payroll already paid or not finalized' },
        });
        throw new HttpError(409, 'This salary has already been paid or is no longer finalized');
      }

      const paymentRes = await recordPayment({
        tx,
        payrollId: latestTx.payroll_id,
        paymentMethod: 'esewa',
        transactionReference: refId,
        paymentDate,
        paidByUserId: latestTx.initiated_by,
      });

      updateEsewaTransactionStatus({
        tx,
        transactionUuid,
        status: 'complete',
        refId,
        esewaStatus: remoteStatus,
        rawResponse: { callback: decoded, statusCheck },
        paymentId: paymentRes.paymentId,
      });

      await logAudit({
        userId: latestTx.initiated_by,
        action: 'PAYMENT_DISBURSED',
        entityName: 'payments',
        entityId: paymentRes.paymentId,
        details: {
          payrollId: latestTx.payroll_id,
          employeeId: paymentRes.employeeId,
          amountPaid: paymentRes.amountPaid,
          paymentMethod: 'esewa',
          ref: refId,
          transactionUuid,
          testMode: config.isTestMode,
        },
        tx,
      });

      if (paymentRes.userId) {
        createNotification({
          userId: paymentRes.userId,
          title: 'Salary Payment Recorded',
          message: `NPR ${Number(paymentRes.amountPaid).toLocaleString()} for ${String(paymentRes.payMonth).padStart(2, '0')}/${paymentRes.payYear} was paid via eSewa Test Mode (Ref: ${refId}).`,
          category: 'payment',
          entityType: 'payments',
          entityId: paymentRes.paymentId,
          createdBy: latestTx.initiated_by,
          tx,
        });
      }

      return { alreadyPaid: false, latestTx, paymentRes };
    });
  } catch (err) {
    const tone = err.status === 409 ? 'warning' : 'error';
    return res.status(err.status || 500).type('html').send(
      renderEsewaCallbackHtml({
        tone,
        title: err.status === 409 ? 'Salary Already Paid' : 'Could Not Record Payment',
        message: err.message || 'Unable to record the salary payment.',
        details: [
          { label: 'Reference', value: refId },
          { label: 'Transaction UUID', value: transactionUuid },
        ],
        postMessagePayload: { type: 'esewa-payment-finished', status: 'conflict', transactionUuid },
      })
    );
  }

  const infoTx = completionResult.latestTx;
  return res.status(200).type('html').send(
    renderEsewaCallbackHtml({
      tone: 'success',
      title: completionResult.alreadyPaid ? 'Payment Already Verified' : 'Payment Completed (Test Mode)',
      message: completionResult.alreadyPaid
        ? 'This eSewa test payment was already recorded.'
        : 'eSewa verified the transaction as COMPLETE and the salary has been marked as paid.',
      details: [
        { label: 'Employee', value: `${infoTx.first_name} ${infoTx.last_name}` },
        { label: 'Amount', value: `NPR ${formatEsewaAmount(infoTx.expected_amount)}` },
        { label: 'eSewa Ref ID', value: refId },
        { label: 'Transaction UUID', value: transactionUuid },
      ],
      postMessagePayload: {
        type: 'esewa-payment-finished',
        status: 'complete',
        transactionUuid,
        payrollId: infoTx.payroll_id,
      },
    })
  );
}

export async function handleEsewaFailure(req, res) {
  let txUuid = typeof req.query?.tx === 'string' ? req.query.tx.trim() : '';
  let decoded = null;

  if (req.query?.data) {
    try {
      decoded = decodeEsewaCallbackData(String(req.query.data));
      if (!txUuid && decoded.transaction_uuid) {
        txUuid = String(decoded.transaction_uuid).trim();
      }
    } catch {
      // Ignore malformed optional failure data payload
    }
  }

  const rawStatus = String(decoded?.status || req.query?.status || 'FAILED').toUpperCase();
  const nextStatus = rawStatus.includes('CANCEL') ? 'cancelled' : 'failed';

  let employeeDisplay = '';
  if (txUuid) {
    const txRow = getEsewaTransactionByUuid(txUuid);
    if (txRow) {
      employeeDisplay = `${txRow.first_name} ${txRow.last_name}`;
      if (txRow.status === 'pending') {
        updateEsewaTransactionStatus({
          transactionUuid: txUuid,
          status: nextStatus,
          esewaStatus: rawStatus,
          rawResponse: decoded ? { failureCallback: decoded } : { failureQuery: { tx: txUuid, status: rawStatus } },
        });
        await logAudit({
          userId: txRow.initiated_by,
          action: 'ESEWA_PAYMENT_FAILED',
          entityName: 'esewa_transactions',
          entityId: txRow.id,
          details: { transactionUuid: txUuid, status: nextStatus, esewaStatus: rawStatus },
        });
      }
    }
  }

  return res.status(200).type('html').send(
    renderEsewaCallbackHtml({
      tone: 'warning',
      title: nextStatus === 'cancelled' ? 'Payment Cancelled' : 'Payment Failed',
      message:
        'The eSewa test payment was not completed. No money was moved and the salary remains finalized (unpaid).',
      details: [
        ...(employeeDisplay ? [{ label: 'Employee', value: employeeDisplay }] : []),
        ...(txUuid ? [{ label: 'Transaction UUID', value: txUuid }] : []),
        { label: 'Status', value: rawStatus },
      ],
      postMessagePayload: {
        type: 'esewa-payment-finished',
        status: nextStatus,
        transactionUuid: txUuid || undefined,
      },
    })
  );
}

export async function getEsewaTransactionStatus(req, res, next) {
  try {
    const transactionUuid = String(req.params.transactionUuid || '').trim();
    if (!transactionUuid) {
      throw new HttpError(400, 'Transaction UUID is required');
    }
    const txRow = getEsewaTransactionByUuid(transactionUuid);
    if (!txRow) {
      throw new HttpError(404, 'eSewa transaction not found');
    }
    res.json({
      transaction: {
        id: txRow.id,
        payroll_id: txRow.payroll_id,
        transaction_uuid: txRow.transaction_uuid,
        product_code: txRow.product_code,
        expected_amount: txRow.expected_amount,
        status: txRow.status,
        ref_id: txRow.ref_id,
        esewa_status: txRow.esewa_status,
        payment_id: txRow.payment_id,
        payroll_status: txRow.payroll_status,
        created_at: txRow.created_at,
        updated_at: txRow.updated_at,
      },
    });
  } catch (err) {
    next(err);
  }
}
