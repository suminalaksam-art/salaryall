import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';
import { listEmployees } from '../models/employeeModel.js';
import { listLeaveRequests } from '../models/attendanceLeaveModel.js';
import {
  createDepartment,
  createDesignation,
  deleteDepartment,
  listAuditLogs,
  listDepartments,
  listDesignations,
  listTaxSlabs,
} from '../models/orgModel.js';
import { listPayrollRuns } from '../models/payrollModel.js';
import { logAudit } from '../services/auditService.js';

const departmentSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(255).optional(),
});

const designationSchema = z.object({
  title: z.string().min(2).max(100),
  levelOrder: z.number().int().min(1).max(20).default(1),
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

export async function getTaxSlabs(_req, res, next) {
  try {
    const taxSlabs = await listTaxSlabs();
    res.json({ taxSlabs });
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
    const [employees, payrolls, leaves, departments] = await Promise.all([
      listEmployees(),
      listPayrollRuns(),
      listLeaveRequests(),
      listDepartments(),
    ]);

    const activeEmployees = employees.filter((e) => e.employment_status === 'active');
    const pendingLeaves = leaves.filter((l) => l.status === 'pending');

    // Group payroll totals by month/year for trend chart
    const periodMap = new Map();
    for (const p of payrolls) {
      const key = `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`;
      const existing = periodMap.get(key) || {
        period: key,
        gross: 0,
        net: 0,
        tax: 0,
        headcount: 0,
      };
      existing.gross += Number(p.gross_salary || 0);
      existing.net += Number(p.net_salary || 0);
      existing.tax += Number(p.tax_deduction || 0);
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
      headcount: 0,
    };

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

    res.json({
      kpis: {
        totalEmployees: employees.length,
        activeEmployees: activeEmployees.length,
        pendingLeaves: pendingLeaves.length,
        latestPeriod: latestPeriod.period,
        latestGrossPayroll: Math.round(latestPeriod.gross * 100) / 100,
        latestNetPayroll: Math.round(latestPeriod.net * 100) / 100,
        latestTaxWithheld: Math.round(latestPeriod.tax * 100) / 100,
      },
      monthlyTrend,
      deptBreakdown,
    });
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
      'Department',
      'Period',
      'Working Days',
      'Unpaid Leave Days',
      'Basic Salary',
      'Allowances',
      'Overtime Pay',
      'Bonuses',
      'Gross Salary',
      'Tax Deduction',
      'Unpaid Leave Deduction',
      'Other Deductions',
      'Net Salary',
      'Status',
    ];

    const csvLines = [headers.join(',')];
    for (const r of rows) {
      csvLines.push(
        [
          r.employee_code,
          `"${r.first_name} ${r.last_name}"`,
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
          Number(r.unpaid_leave_deduction).toFixed(2),
          Number(r.other_deductions).toFixed(2),
          Number(r.net_salary).toFixed(2),
          r.status,
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="salaryall-payroll-report.csv"');
    res.send(csvLines.join('\n'));
  } catch (err) {
    next(err);
  }
}
