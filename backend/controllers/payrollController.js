import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  addBonusOrDeduction,
  adjustDraftPayroll,
  finalizePayrollRows,
  generateMonthlyPayroll,
  getPayslipById,
  listBonusesAndDeductions,
  listPayrollRuns,
  listPayslips,
  recordPayment,
} from '../models/payrollModel.js';
import { logAudit } from '../services/auditService.js';
import { streamPayslipPdf } from '../services/pdfService.js';

const generateSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  workingDays: z.coerce.number().int().min(1).max(31).default(22),
});

const adjustSchema = z.object({
  overtimePay: z.coerce.number().nonnegative(),
  totalBonuses: z.coerce.number().nonnegative(),
  otherDeductions: z.coerce.number().nonnegative(),
});

const finalizeSchema = z.object({
  payrollIds: z.array(z.coerce.number().int().positive()).min(1),
});

const paymentSchema = z.object({
  payrollId: z.coerce.number().int().positive(),
  paymentMethod: z.enum(['bank_transfer', 'cheque', 'cash']).default('bank_transfer'),
  transactionReference: z.string().min(2).max(120),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const bonusDeductionSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  title: z.string().min(2).max(120),
  amount: z.coerce.number().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  remarks: z.string().max(255).optional(),
});

export async function getPayrolls(req, res, next) {
  try {
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const payrolls = await listPayrollRuns({ month, year, employeeId });
    res.json({ payrolls });
  } catch (err) {
    next(err);
  }
}

export async function postGeneratePayroll(req, res, next) {
  try {
    const parsed = generateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid payroll period');
    }

    const createdIds = await withTransaction(async (tx) => {
      const ids = await generateMonthlyPayroll({
        tx,
        month: parsed.data.month,
        year: parsed.data.year,
        workingDays: parsed.data.workingDays,
        generatedByUserId: req.user.userId,
      });

      await logAudit({
        userId: req.user.userId,
        action: 'PAYROLL_GENERATED',
        entityName: 'payroll',
        details: {
          month: parsed.data.month,
          year: parsed.data.year,
          count: ids.length,
        },
        tx,
      });

      return ids;
    });

    res.status(201).json({
      createdCount: createdIds.length,
      createdIds,
      message:
        createdIds.length > 0
          ? `Generated draft payroll for ${createdIds.length} active employees.`
          : 'Payroll records already exist for all active employees in this period.',
    });
  } catch (err) {
    next(err);
  }
}

export async function putAdjustPayroll(req, res, next) {
  try {
    const payrollId = Number(req.params.id);
    const parsed = adjustSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid adjustment values');
    }
    const ok = await adjustDraftPayroll({ payrollId, ...parsed.data });
    if (!ok) throw new HttpError(404, 'Payroll record not found');

    await logAudit({
      userId: req.user.userId,
      action: 'PAYROLL_DRAFT_ADJUSTED',
      entityName: 'payroll',
      entityId: payrollId,
      details: parsed.data,
    });

    res.json({ message: 'Draft payroll adjusted' });
  } catch (err) {
    next(err);
  }
}

export async function patchFinalizePayroll(req, res, next) {
  try {
    const parsed = finalizeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'Select at least one draft payroll entry to finalize');
    }

    const finalizedIds = await withTransaction(async (tx) => {
      const ids = await finalizePayrollRows({ tx, payrollIds: parsed.data.payrollIds });
      await logAudit({
        userId: req.user.userId,
        action: 'PAYROLL_FINALIZED',
        entityName: 'payroll',
        details: { count: ids.length, payrollIds: ids },
        tx,
      });
      return ids;
    });

    res.json({
      finalizedCount: finalizedIds.length,
      finalizedIds,
    });
  } catch (err) {
    next(err);
  }
}

export async function postPayment(req, res, next) {
  try {
    const parsed = paymentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid payment details');
    }

    const paymentId = await withTransaction(async (tx) => {
      const id = await recordPayment({
        tx,
        payrollId: parsed.data.payrollId,
        paymentMethod: parsed.data.paymentMethod,
        transactionReference: parsed.data.transactionReference,
        paymentDate: parsed.data.paymentDate,
        paidByUserId: req.user.userId,
      });
      await logAudit({
        userId: req.user.userId,
        action: 'PAYMENT_DISBURSED',
        entityName: 'payments',
        entityId: id,
        details: { payrollId: parsed.data.payrollId, ref: parsed.data.transactionReference },
        tx,
      });
      return id;
    });

    res.status(201).json({ paymentId });
  } catch (err) {
    next(err);
  }
}

export async function getPayslips(req, res, next) {
  try {
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const payslips = await listPayslips({ employeeId });
    res.json({ payslips });
  } catch (err) {
    next(err);
  }
}

export async function getPayslipDetail(req, res, next) {
  try {
    const payslipId = Number(req.params.id);
    const payslip = await getPayslipById(payslipId);
    if (!payslip) throw new HttpError(404, 'Payslip not found');

    if (req.user.role !== 'admin' && payslip.employee_id !== req.user.employeeId) {
      throw new HttpError(403, 'You can only view your own payslips');
    }

    res.json({ payslip });
  } catch (err) {
    next(err);
  }
}

export async function downloadPayslipPdf(req, res, next) {
  try {
    const payslipId = Number(req.params.id);
    const payslip = await getPayslipById(payslipId);
    if (!payslip) throw new HttpError(404, 'Payslip not found');

    if (req.user.role !== 'admin' && payslip.employee_id !== req.user.employeeId) {
      throw new HttpError(403, 'You can only download your own payslips');
    }

    streamPayslipPdf(res, payslip);
  } catch (err) {
    next(err);
  }
}

export async function getBonusesDeductions(_req, res, next) {
  try {
    const data = await listBonusesAndDeductions();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function postBonus(req, res, next) {
  try {
    const parsed = bonusDeductionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid bonus payload');
    }
    const id = await addBonusOrDeduction({ type: 'bonus', ...parsed.data });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function postDeduction(req, res, next) {
  try {
    const parsed = bonusDeductionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid deduction payload');
    }
    const id = await addBonusOrDeduction({ type: 'deduction', ...parsed.data });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}
