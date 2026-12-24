import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  addBonusOrDeduction,
  adjustDraftPayroll,
  createControlledPayrollCorrection,
  createSalaryAdvance,
  deleteSalaryAdvance,
  finalizePayrollRows,
  generateMonthlyPayroll,
  getPayrollOwnerById,
  getPayslipById,
  listBonusesAndDeductions,
  listPayments,
  listPayrollDetails,
  listPayrollRuns,
  listPayslips,
  listSalaryAdvances,
  listSalaryComponents,
  previewMonthlyPayroll,
  recordPayment,
  simulateEmployeeTds,
  updateSalaryAdvanceStatus,
} from '../models/payrollModel.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { streamBulkPayslipsPdf, streamPayslipPdf } from '../services/pdfService.js';

const generateSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  bsYear: z.coerce.number().int().min(2075).max(2120).optional(),
  bsMonth: z.coerce.number().int().min(1).max(12).optional(),
  workingDays: z.coerce.number().int().min(1).max(31).default(26),
  includeDashainBonus: z.boolean().default(false),
  employeeIds: z.array(z.coerce.number().int().positive()).optional(),
});

const previewSchema = generateSchema.extend({
  search: z.string().max(120).optional(),
});

const correctionSchema = z.object({
  type: z.enum(['addition', 'deduction']),
  title: z.string().min(2).max(120),
  amount: z.coerce.number().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(3).max(200),
});

const simulateTdsSchema = z.object({
  monthlyBasic: z.coerce.number().nonnegative().default(0),
  monthlyAllowances: z.coerce.number().nonnegative().default(0),
  maritalStatus: z.enum(['single', 'married']).default('single'),
  enrollSsf: z.boolean().default(true),
  enrollEpf: z.boolean().default(false),
  citMonthly: z.coerce.number().nonnegative().default(0),
  fiscalYear: z.string().min(4).max(16).optional(),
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

const advanceSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  title: z.string().min(2).max(120),
  advanceType: z.enum(['peski', 'loan']).default('peski'),
  totalAmount: z.coerce.number().positive(),
  monthlyInstallment: z.coerce.number().positive(),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  remarks: z.string().max(255).optional(),
});

export async function getPayrolls(req, res, next) {
  try {
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const bsMonth = req.query.bsMonth ? Number(req.query.bsMonth) : null;
    const bsYear = req.query.bsYear ? Number(req.query.bsYear) : null;
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const payrolls = await listPayrollRuns({ month, year, bsMonth, bsYear, employeeId });
    res.json({ payrolls });
  } catch (err) {
    next(err);
  }
}

export async function postPreviewPayroll(req, res, next) {
  try {
    const parsed = previewSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid payroll period');
    }
    const preview = await previewMonthlyPayroll(parsed.data);
    res.json({ preview });
  } catch (err) {
    next(err);
  }
}

export async function postSimulateTds(req, res, next) {
  try {
    const parsed = simulateTdsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid simulation input');
    }
    const simulation = await simulateEmployeeTds(parsed.data);
    res.json({ simulation });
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

    const result = await withTransaction(async (tx) => {
      const generated = await generateMonthlyPayroll({
        tx,
        month: parsed.data.month,
        year: parsed.data.year,
        bsYear: parsed.data.bsYear,
        bsMonth: parsed.data.bsMonth,
        workingDays: parsed.data.workingDays,
        includeDashainBonus: parsed.data.includeDashainBonus,
        employeeIds: parsed.data.employeeIds,
        generatedByUserId: req.user.userId,
      });

      await logAudit({
        userId: req.user.userId,
        action: 'PAYROLL_GENERATED',
        entityName: 'payroll',
        details: {
          month: generated.adMonth,
          year: generated.adYear,
          bsYear: generated.bsYear,
          bsMonth: generated.bsMonth,
          bsLabel: generated.bsLabel,
          includeDashainBonus: parsed.data.includeDashainBonus,
          selectedEmployeeCount: parsed.data.employeeIds?.length || null,
          createdCount: generated.createdIds.length,
          updatedDraftCount: generated.updatedIds.length,
        },
        tx,
      });

      return generated;
    });

    const createdCount = result.createdIds.length;
    const updatedDraftCount = result.updatedIds.length;
    const scopeLabel =
      parsed.data.employeeIds && parsed.data.employeeIds.length > 0
        ? 'selected employee(s)'
        : 'eligible active employee(s)';
    let message = `All ${scopeLabel} already have finalized or paid payroll records for ${result.bsLabel}.`;
    if (createdCount > 0 && updatedDraftCount > 0) {
      message = `Generated draft payroll for ${createdCount} employee(s) and updated ${updatedDraftCount} existing draft(s) for ${result.bsLabel} with latest approved overtime and leave data.`;
    } else if (createdCount > 0) {
      message = `Generated draft payroll for ${createdCount} ${scopeLabel} for ${result.bsLabel}.`;
    } else if (updatedDraftCount > 0) {
      message = `Updated ${updatedDraftCount} existing draft payroll record(s) for ${result.bsLabel} with latest approved overtime and leave data.`;
    }

    res.status(201).json({
      bsYear: result.bsYear,
      bsMonth: result.bsMonth,
      bsLabel: result.bsLabel,
      adYear: result.adYear,
      adMonth: result.adMonth,
      createdCount,
      updatedDraftCount,
      createdIds: result.createdIds,
      updatedIds: result.updatedIds,
      message,
    });
  } catch (err) {
    next(err);
  }
}

export async function postPayrollCorrection(req, res, next) {
  try {
    const payrollId = Number(req.params.id);
    if (!Number.isInteger(payrollId) || payrollId <= 0) {
      throw new HttpError(400, 'Invalid payroll ID');
    }
    const parsed = correctionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid correction payload');
    }

    const result = await withTransaction(async (tx) => {
      const correction = createControlledPayrollCorrection({
        tx,
        payrollId,
        type: parsed.data.type,
        title: parsed.data.title,
        amount: parsed.data.amount,
        effectiveDate: parsed.data.effectiveDate,
        reason: parsed.data.reason,
      });

      await logAudit({
        userId: req.user.userId,
        action: 'PAYROLL_CORRECTION_ISSUED',
        entityName: 'payroll',
        entityId: payrollId,
        details: {
          correctionId: correction.correctionId,
          table: correction.table,
          type: correction.type,
          amount: correction.amount,
          effectiveDate: correction.effectiveDate,
          reason: parsed.data.reason,
        },
        tx,
      });

      if (correction.employeeUserId) {
        createNotification({
          userId: correction.employeeUserId,
          title: 'Payroll Correction Scheduled',
          message: `A controlled ${correction.type} of NPR ${correction.amount.toLocaleString()} (${parsed.data.title}) was scheduled for ${parsed.data.effectiveDate} referencing your finalized ${correction.sourcePeriodLabel} payroll.`,
          category: 'salary',
          entityType: 'payroll',
          entityId: payrollId,
          createdBy: req.user.userId,
          tx,
        });
      }

      return correction;
    });

    res.status(201).json({
      correction: result,
      message: `Correction queued for ${result.effectiveDate} payroll without altering the locked ${result.sourcePeriodLabel} payslip.`,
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

    const finalizedItems = await withTransaction(async (tx) => {
      const items = await finalizePayrollRows({ tx, payrollIds: parsed.data.payrollIds });
      const ids = items.map((item) => item.id);
      await logAudit({
        userId: req.user.userId,
        action: 'PAYROLL_FINALIZED',
        entityName: 'payroll',
        details: { count: ids.length, payrollIds: ids },
        tx,
      });
      for (const item of items) {
        if (item.userId) {
          createNotification({
            userId: item.userId,
            title: 'New Payslip Available',
            message: `Payslip ${item.payslipNumber} for ${String(item.payMonth).padStart(2, '0')}/${item.payYear} is ready (Net: NPR ${Number(item.netSalary).toLocaleString()}).`,
            category: 'payslip',
            entityType: 'payroll',
            entityId: item.id,
            createdBy: req.user.userId,
            tx,
          });
        }
      }
      return items;
    });

    res.json({
      finalizedCount: finalizedItems.length,
      finalizedIds: finalizedItems.map((i) => i.id),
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

    const paymentResult = await withTransaction(async (tx) => {
      const result = await recordPayment({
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
        entityId: result.paymentId,
        details: {
          payrollId: parsed.data.payrollId,
          employeeId: result.employeeId,
          amountPaid: result.amountPaid,
          ref: parsed.data.transactionReference,
        },
        tx,
      });
      if (result.userId) {
        createNotification({
          userId: result.userId,
          title: 'Salary Payment Recorded',
          message: `NPR ${Number(result.amountPaid).toLocaleString()} for ${String(result.payMonth).padStart(2, '0')}/${result.payYear} was paid via ${parsed.data.paymentMethod.replace(/_/g, ' ')} (Ref: ${parsed.data.transactionReference}).`,
          category: 'payment',
          entityType: 'payments',
          entityId: result.paymentId,
          createdBy: req.user.userId,
          tx,
        });
      }
      return result;
    });

    res.status(201).json({ paymentId: paymentResult.paymentId });
  } catch (err) {
    next(err);
  }
}

export async function getPayslips(req, res, next) {
  try {
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const payslips = await listPayslips({ employeeId, month, year });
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

export async function downloadBulkPayslipsPdf(req, res, next) {
  try {
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const payslips = await listPayslips({ month, year });
    if (!payslips.length) {
      throw new HttpError(404, 'No finalized payslips found for the selected period');
    }
    const tag = year && month ? `${year}-${String(month).padStart(2, '0')}` : 'All_Periods';
    streamBulkPayslipsPdf(res, payslips, `SalaryPayroll_Payslips_${tag}.pdf`);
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
    await logAudit({
      userId: req.user.userId,
      action: 'BONUS_ADDED',
      entityName: 'bonuses',
      entityId: id,
      details: parsed.data,
    });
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
    await logAudit({
      userId: req.user.userId,
      action: 'DEDUCTION_ADDED',
      entityName: 'deductions',
      entityId: id,
      details: parsed.data,
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function getAdvances(_req, res, next) {
  try {
    const advances = await listSalaryAdvances();
    res.json({ advances });
  } catch (err) {
    next(err);
  }
}

export async function postAdvance(req, res, next) {
  try {
    const parsed = advanceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid advance payload');
    }
    const id = await createSalaryAdvance(parsed.data);
    await logAudit({
      userId: req.user.userId,
      action: 'SALARY_ADVANCE_ISSUED',
      entityName: 'salary_advances',
      entityId: id,
      details: parsed.data,
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function patchAdvanceStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!['active', 'settled', 'paused'].includes(status)) {
      throw new HttpError(400, 'Invalid advance status');
    }
    await updateSalaryAdvanceStatus(id, status);
    res.json({ message: 'Advance status updated' });
  } catch (err) {
    next(err);
  }
}

export async function removeAdvance(req, res, next) {
  try {
    const id = Number(req.params.id);
    await deleteSalaryAdvance(id);
    res.json({ message: 'Salary advance removed' });
  } catch (err) {
    next(err);
  }
}

export async function getPayments(req, res, next) {
  try {
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const payments = await listPayments({ employeeId });
    res.json({ payments });
  } catch (err) {
    next(err);
  }
}

export async function getPayrollDetails(req, res, next) {
  try {
    const payrollId = Number(req.params.id);
    if (!Number.isInteger(payrollId) || payrollId <= 0) {
      throw new HttpError(400, 'Invalid payroll ID');
    }
    const owner = await getPayrollOwnerById(payrollId);
    if (!owner) throw new HttpError(404, 'Payroll record not found');
    if (req.user.role !== 'admin' && owner.employee_id !== req.user.employeeId) {
      throw new HttpError(403, 'You can only view your own payroll details');
    }
    const details = await listPayrollDetails(payrollId);
    res.json({ details });
  } catch (err) {
    next(err);
  }
}

export async function getSalaryComponents(_req, res, next) {
  try {
    const components = await listSalaryComponents();
    res.json({ components });
  } catch (err) {
    next(err);
  }
}
