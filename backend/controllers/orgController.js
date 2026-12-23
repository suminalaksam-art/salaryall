import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';
import { listEmployees } from '../models/employeeModel.js';
import { listLeaveRequests } from '../models/attendanceLeaveModel.js';
import {
  createDepartment,
  createDesignation,
  createTaxSlab,
  deleteDepartment,
  deleteTaxSlab,
  getCompanyProfile,
  getPayrollSettings,
  getTodayAttendanceCounts,
  listAuditLogs,
  listDepartments,
  listDesignations,
  listPendingPasswordResets,
  listTaxSlabs,
  updatePayrollSettings,
  updateTaxSlab,
} from '../models/orgModel.js';
import { listPayrollRuns, listSalaryAdvances } from '../models/payrollModel.js';
import { logAudit } from '../services/auditService.js';
import {
  listNotificationsForUser,
  markAllNotificationsReadForUser,
  markNotificationReadForUser,
} from '../services/notificationService.js';

const departmentSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(255).optional(),
});

const designationSchema = z.object({
  title: z.string().min(2).max(100),
  levelOrder: z.number().int().min(1).max(20).default(1),
});

const taxSlabSchema = z.object({
  slabName: z.string().min(2).max(120),
  maritalStatus: z.enum(['single', 'married']).default('single'),
  minAnnualIncome: z.coerce.number().nonnegative(),
  maxAnnualIncome: z.union([z.coerce.number().nonnegative(), z.null(), z.literal('')]).optional(),
  taxRatePercent: z.coerce.number().min(0).max(60),
  fiscalYear: z.string().min(4).max(16).optional(),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  effectiveTo: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.null(), z.literal('')]).optional(),
  isActive: z.union([z.boolean(), z.number()]).default(true),
});

export async function getDepartments(_req, res, next) {
  try {
    const departments = await listDepartments();
    res.json({ departments });
  } catch (err) {
    next(err);
  }
}

export async function postDepartment(req, res, next) {
  try {
    const parsed = departmentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid department');
    }
    const created = await createDepartment(parsed.data);
    await logAudit({
      userId: req.user.userId,
      action: 'DEPARTMENT_CREATED',
      entityName: 'departments',
      entityId: created.id,
      details: { name: created.name },
    });
    res.status(201).json({ department: created });
  } catch (err) {
    next(err);
  }
}

export async function removeDepartment(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid department ID');
    await deleteDepartment(id);
    await logAudit({
      userId: req.user.userId,
      action: 'DEPARTMENT_DELETED',
      entityName: 'departments',
      entityId: id,
    });
    res.json({ message: 'Department deleted' });
  } catch (err) {
    next(err);
  }
}

export async function getDesignations(_req, res, next) {
  try {
    const designations = await listDesignations();
    res.json({ designations });
  } catch (err) {
    next(err);
  }
}

export async function postDesignation(req, res, next) {
  try {
    const parsed = designationSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid designation');
    }
    const created = await createDesignation(parsed.data);
    res.status(201).json({ designation: created });
  } catch (err) {
    next(err);
  }
}

export async function getTaxSlabs(req, res, next) {
  try {
    const taxSlabs = await listTaxSlabs({ fiscalYear: req.query.fiscalYear || null });
    res.json({ taxSlabs });
  } catch (err) {
    next(err);
  }
}

export async function postTaxSlab(req, res, next) {
  try {
    const parsed = taxSlabSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid tax slab');
    }
    const id = await createTaxSlab(parsed.data);
    await logAudit({
      userId: req.user.userId,
      action: 'TAX_SLAB_CREATED',
      entityName: 'tax_slabs',
      entityId: id,
      details: parsed.data,
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function putTaxSlab(req, res, next) {
  try {
    const id = Number(req.params.id);
    const parsed = taxSlabSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid tax slab');
    }
    await updateTaxSlab(id, parsed.data);
    await logAudit({
      userId: req.user.userId,
      action: 'TAX_SLAB_UPDATED',
      entityName: 'tax_slabs',
      entityId: id,
    });
    res.json({ message: 'Tax slab updated' });
  } catch (err) {
    next(err);
  }
}

export async function removeTaxSlab(req, res, next) {
  try {
    const id = Number(req.params.id);
    await deleteTaxSlab(id);
    res.json({ message: 'Tax slab deleted' });
  } catch (err) {
    next(err);
  }
}

export async function getSettings(_req, res, next) {
  try {
    const settings = await getPayrollSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
}

export async function putSettings(req, res, next) {
  try {
    const current = await getPayrollSettings();
    const b = req.body || {};
    const merged = {
      company_name: String(b.company_name ?? current.company_name),
      company_pan: String(b.company_pan ?? current.company_pan),
      company_ssf_code: String(b.company_ssf_code ?? current.company_ssf_code),
      fiscal_year: String(b.fiscal_year ?? current.fiscal_year),
      calendar_mode: b.calendar_mode === 'AD' ? 'AD' : 'BS',
      current_bs_year: Number(b.current_bs_year ?? current.current_bs_year),
      current_bs_month: Number(b.current_bs_month ?? current.current_bs_month),
      working_days_per_month: Number(b.working_days_per_month ?? current.working_days_per_month),
      overtime_multiplier: Number(b.overtime_multiplier ?? current.overtime_multiplier),
      ssf_employee_percent: Number(b.ssf_employee_percent ?? current.ssf_employee_percent),
      ssf_employer_percent: Number(b.ssf_employer_percent ?? current.ssf_employer_percent),
      epf_employee_percent: Number(b.epf_employee_percent ?? current.epf_employee_percent),
      epf_employer_percent: Number(b.epf_employer_percent ?? current.epf_employer_percent),
      cit_max_annual_limit: Number(b.cit_max_annual_limit ?? current.cit_max_annual_limit),
      dashain_bonus_enabled:
        b.dashain_bonus_enabled !== undefined
          ? Boolean(b.dashain_bonus_enabled)
          : Boolean(current.dashain_bonus_enabled),
      dashain_bonus_month_bs: Number(b.dashain_bonus_month_bs ?? current.dashain_bonus_month_bs),
      dashain_bonus_multiplier: Number(
        b.dashain_bonus_multiplier ?? current.dashain_bonus_multiplier
      ),
      default_allowance_housing: Number(
        b.default_allowance_housing ?? current.default_allowance_housing
      ),
      default_allowance_transport: Number(
        b.default_allowance_transport ?? current.default_allowance_transport
      ),
      default_allowance_medical: Number(
        b.default_allowance_medical ?? current.default_allowance_medical
      ),
      default_bank_format: String(b.default_bank_format ?? current.default_bank_format),
      language: b.language === 'ne' ? 'ne' : b.language === 'en' ? 'en' : current.language || 'en',
      date_format: ['BS', 'AD', 'BOTH'].includes(b.date_format)
        ? b.date_format
        : current.date_format || 'BOTH',
    };
    const updated = await updatePayrollSettings(merged);
    await logAudit({
      userId: req.user.userId,
      action: 'PAYROLL_SETTINGS_UPDATED',
      entityName: 'payroll_settings',
      entityId: 1,
    });
    res.json({ settings: updated });
  } catch (err) {
    next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const logs = await listAuditLogs(req.query.limit);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardSummary(_req, res, next) {
  try {
    const [employees, payrolls, leaves, departments, advances, settings, attendanceCounts] = await Promise.all([
      listEmployees(),
      listPayrollRuns(),
      listLeaveRequests(),
      listDepartments(),
      listSalaryAdvances(),
      getPayrollSettings(),
      getTodayAttendanceCounts(),
    ]);

    const activeEmployees = employees.filter((e) => e.employment_status === 'active');
    const pendingLeaves = leaves.filter((l) => l.status === 'pending');

    const periodMap = new Map();
    for (const p of payrolls) {
      const key = `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`;
      const existing = periodMap.get(key) || {
        period: key,
        gross: 0,
        net: 0,
        tax: 0,
        ssfTotal: 0,
        epfTotal: 0,
        citTotal: 0,
        headcount: 0,
      };
      existing.gross += Number(p.gross_salary || 0);
      existing.net += Number(p.net_salary || 0);
      existing.tax += Number(p.tax_deduction || 0);
      existing.ssfTotal += Number(p.ssf_employee || 0) + Number(p.ssf_employer || 0);
      existing.epfTotal += Number(p.epf_employee || 0) + Number(p.epf_employer || 0);
      existing.citTotal += Number(p.cit_deduction || 0);
      existing.headcount += 1;
      periodMap.set(key, existing);
    }

    const monthlyTrend = Array.from(periodMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    );

    const latestPeriod = monthlyTrend[monthlyTrend.length - 1] || {
      period: 'N/A',
      gross: 0,
      net: 0,
      tax: 0,
      ssfTotal: 0,
      epfTotal: 0,
      citTotal: 0,
      headcount: 0,
    };

    const activeAdvancesTotal = advances
      .filter((a) => a.status === 'active')
      .reduce((sum, a) => sum + Number(a.remaining_balance || 0), 0);

    const deptBreakdown = departments.map((dept) => {
      const deptEmps = activeEmployees.filter((e) => e.department_id === dept.id);
      const monthlyCommitment = deptEmps.reduce(
        (sum, e) =>
          sum +
          Number(e.basic_salary || 0) +
          Number(e.housing_allowance || 0) +
          Number(e.transport_allowance || 0) +
          Number(e.medical_allowance || 0) +
          Number(e.other_allowances || 0),
        0
      );
      return {
        department: dept.name,
        headcount: deptEmps.length,
        monthlyCommitment: Math.round(monthlyCommitment * 100) / 100,
      };
    });

    const latestRows =
      latestPeriod.period !== 'N/A'
        ? payrolls.filter((p) => `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}` === latestPeriod.period)
        : [];
    const latestPayrollStatus = !latestRows.length
      ? 'none'
      : latestRows.every((p) => p.status === 'paid')
        ? 'paid'
        : latestRows.some((p) => p.status === 'draft')
          ? 'draft'
          : 'finalized';

    res.json({
      kpis: {
        totalEmployees: employees.length,
        activeEmployees: activeEmployees.length,
        presentToday: attendanceCounts.presentToday,
        onLeaveToday: attendanceCounts.onLeaveToday,
        pendingLeaves: pendingLeaves.length,
        latestPeriod: latestPeriod.period,
        latestPayrollStatus,
        latestGrossPayroll: Math.round(latestPeriod.gross * 100) / 100,
        latestNetPayroll: Math.round(latestPeriod.net * 100) / 100,
        latestTaxWithheld: Math.round(latestPeriod.tax * 100) / 100,
        latestSsfLiability: Math.round(latestPeriod.ssfTotal * 100) / 100,
        latestEpfLiability: Math.round(latestPeriod.epfTotal * 100) / 100,
        latestCitLiability: Math.round(latestPeriod.citTotal * 100) / 100,
        activeAdvancesTotal: Math.round(activeAdvancesTotal * 100) / 100,
      },
      settings,
      monthlyTrend,
      deptBreakdown,
    });
  } catch (err) {
    next(err);
  }
}

export async function getCompany(_req, res, next) {
  try {
    const company = await getCompanyProfile();
    res.json({ company });
  } catch (err) {
    next(err);
  }
}

export async function getPasswordResetRequests(_req, res, next) {
  try {
    const requests = await listPendingPasswordResets();
    res.json({ requests });
  } catch (err) {
    next(err);
  }
}

export async function exportPayrollCsv(req, res, next) {
  try {
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const rows = await listPayrollRuns({ month, year });

    const headers = [
      'Employee Code',
      'Name',
      'PAN',
      'Marital Status',
      'Department',
      'Period',
      'Working Days',
      'Unpaid Leave Days',
      'Basic Salary',
      'Allowances',
      'Overtime Pay',
      'Bonuses',
      'Gross Salary',
      'TDS Tax',
      'SSF Employee',
      'SSF Employer',
      'EPF Employee',
      'CIT Deduction',
      'Peski / Advance',
      'LOP Deduction',
      'Net Salary',
      'Status',
    ];

    const csvLines = [headers.join(',')];
    for (const r of rows) {
      csvLines.push(
        [
          r.employee_code,
          `"${r.first_name} ${r.last_name}"`,
          r.pan_number || r.tax_id_number || '',
          r.marital_status || 'single',
          `"${r.department_name}"`,
          `${r.pay_year}-${String(r.pay_month).padStart(2, '0')}`,
          r.working_days,
          r.unpaid_leave_days,
          Number(r.basic_salary).toFixed(2),
          Number(r.total_allowances).toFixed(2),
          Number(r.overtime_pay).toFixed(2),
          Number(r.total_bonuses).toFixed(2),
          Number(r.gross_salary).toFixed(2),
          Number(r.tax_deduction).toFixed(2),
          Number(r.ssf_employee || 0).toFixed(2),
          Number(r.ssf_employer || 0).toFixed(2),
          Number(r.epf_employee || 0).toFixed(2),
          Number(r.cit_deduction || 0).toFixed(2),
          Number(r.advance_deduction || 0).toFixed(2),
          Number(r.unpaid_leave_deduction).toFixed(2),
          Number(r.net_salary).toFixed(2),
          r.status,
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="salarypayroll-report.csv"');
    res.send(csvLines.join('\n'));
  } catch (err) {
    next(err);
  }
}

export async function getNotifications(req, res, next) {
  try {
    const notifications = listNotificationsForUser({
      userId: req.user.userId,
      role: req.user.role,
      limit: req.query.limit,
    });
    const unreadCount = notifications.filter((n) => Number(n.is_read) === 0).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
}

export async function patchNotificationRead(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid notification ID');
    }
    const result = markNotificationReadForUser({
      notificationId: id,
      userId: req.user.userId,
      role: req.user.role,
    });
    if (!result.found) throw new HttpError(404, 'Notification not found');
    if (!result.allowed) throw new HttpError(403, 'You cannot modify this notification');
    res.json({ message: 'Notification marked as read' });
  } catch (err) {
    next(err);
  }
}

export async function patchAllNotificationsRead(req, res, next) {
  try {
    markAllNotificationsReadForUser({
      userId: req.user.userId,
      role: req.user.role,
    });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
}
