import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  createEmployeeWithStructure,
  getEmployeeById,
  listEmployees,
  listSalaryStructures,
  setEmployeeActiveStatus,
  updateEmployeeProfile,
  updateSalaryStructure,
} from '../models/employeeModel.js';
import {
  findUserByEmployeeId,
  markPasswordResetRequestsResolved,
  updateUserPasswordHash,
} from '../models/authModel.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';

const onboardSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8, 'Initial password must be at least 8 characters'),
  role: z.enum(['admin', 'employee']).default('employee'),
  employeeCode: z.string().trim().min(2).max(32),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  phone: z.string().max(30).optional(),
  address: z.string().max(255).optional(),
  hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departmentId: z.coerce.number().int().positive(),
  designationId: z.coerce.number().int().positive(),
  maritalStatus: z.enum(['single', 'married']).default('single'),
  panNumber: z.string().max(64).optional(),
  ssfNumber: z.string().max(64).optional(),
  epfNumber: z.string().max(64).optional(),
  citNumber: z.string().max(64).optional(),
  enrollSsf: z.boolean().default(true),
  enrollEpf: z.boolean().default(false),
  citMonthlyAmount: z.coerce.number().nonnegative().default(0),
  bankName: z.string().max(100).optional(),
  bankBranch: z.string().max(100).optional(),
  bankAccountNumber: z.string().max(64).optional(),
  taxIdNumber: z.string().max(64).optional(),
  basicSalary: z.coerce.number().nonnegative(),
  housingAllowance: z.coerce.number().nonnegative().default(0),
  transportAllowance: z.coerce.number().nonnegative().default(0),
  medicalAllowance: z.coerce.number().nonnegative().default(0),
  otherAllowances: z.coerce.number().nonnegative().default(0),
  providentFundPercent: z.coerce.number().min(0).max(50).default(10),
});

const salaryStructureSchema = z.object({
  basicSalary: z.coerce.number().positive(),
  housingAllowance: z.coerce.number().nonnegative().default(0),
  transportAllowance: z.coerce.number().nonnegative().default(0),
  medicalAllowance: z.coerce.number().nonnegative().default(0),
  otherAllowances: z.coerce.number().nonnegative().default(0),
  providentFundPercent: z.coerce.number().min(0).max(50).default(10),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  remarks: z.string().max(255).optional(),
});

export async function getAllEmployees(_req, res, next) {
  try {
    const employees = await listEmployees();
    res.json({ employees });
  } catch (err) {
    next(err);
  }
}

export async function getEmployeeDetail(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new HttpError(400, 'Invalid employee ID');
    }

    if (req.user.role !== 'admin' && req.user.employeeId !== targetId) {
      throw new HttpError(403, 'You can only view your own employee profile');
    }

    const employee = await getEmployeeById(targetId);
    if (!employee) throw new HttpError(404, 'Employee not found');
    res.json({ employee });
  } catch (err) {
    next(err);
  }
}

export async function onboardEmployee(req, res, next) {
  try {
    const parsed = onboardSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid employee data');
    }

    const d = parsed.data;
    const passwordHash = await bcrypt.hash(d.password, 10);

    const created = await withTransaction(async (tx) => {
      const result = await createEmployeeWithStructure({
        tx,
        email: d.email,
        passwordHash,
        role: d.role,
        employeeCode: d.employeeCode,
        firstName: d.firstName,
        lastName: d.lastName,
        phone: d.phone,
        address: d.address,
        hireDate: d.hireDate,
        departmentId: d.departmentId,
        designationId: d.designationId,
        maritalStatus: d.maritalStatus,
        panNumber: d.panNumber || d.taxIdNumber,
        ssfNumber: d.ssfNumber,
        epfNumber: d.epfNumber,
        citNumber: d.citNumber,
        enrollSsf: d.enrollSsf,
        enrollEpf: d.enrollEpf,
        citMonthlyAmount: d.citMonthlyAmount,
        bankName: d.bankName,
        bankBranch: d.bankBranch,
        bankAccountNumber: d.bankAccountNumber,
        taxIdNumber: d.panNumber || d.taxIdNumber,
        salary: {
          basicSalary: d.basicSalary,
          housingAllowance: d.housingAllowance,
          transportAllowance: d.transportAllowance,
          medicalAllowance: d.medicalAllowance,
          otherAllowances: d.otherAllowances,
          providentFundPercent: d.providentFundPercent,
        },
      });

      await logAudit({
        userId: req.user.userId,
        action: 'EMPLOYEE_ONBOARDED',
        entityName: 'employees',
        entityId: result.employeeId,
        details: { employeeCode: d.employeeCode, email: d.email },
        tx,
      });

      return result;
    });

    const employee = await getEmployeeById(created.employeeId);
    res.status(201).json({ employee });
  } catch (err) {
    next(err);
  }
}

export async function updateEmployee(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new HttpError(400, 'Invalid employee ID');
    }
    if (req.user.role !== 'admin' && req.user.employeeId !== targetId) {
      throw new HttpError(403, 'Forbidden');
    }

    const existing = await getEmployeeById(targetId);
    if (!existing) throw new HttpError(404, 'Employee not found');

    const isAdmin = req.user.role === 'admin';
    const body = req.body || {};
    await updateEmployeeProfile(targetId, {
      firstName: isAdmin ? String(body.firstName || existing.first_name) : existing.first_name,
      lastName: isAdmin ? String(body.lastName || existing.last_name) : existing.last_name,
      phone: body.phone ?? existing.phone,
      address: body.address ?? existing.address,
      departmentId: isAdmin && body.departmentId ? Number(body.departmentId) : existing.department_id,
      designationId: isAdmin && body.designationId ? Number(body.designationId) : existing.designation_id,
      maritalStatus:
        isAdmin && body.maritalStatus ? String(body.maritalStatus) : existing.marital_status,
      panNumber: isAdmin ? (body.panNumber ?? existing.pan_number ?? existing.tax_id_number) : existing.pan_number,
      ssfNumber: isAdmin ? (body.ssfNumber ?? existing.ssf_number) : existing.ssf_number,
      epfNumber: isAdmin ? (body.epfNumber ?? existing.epf_number) : existing.epf_number,
      citNumber: isAdmin ? (body.citNumber ?? existing.cit_number) : existing.cit_number,
      enrollSsf: isAdmin
        ? body.enrollSsf !== undefined
          ? Boolean(body.enrollSsf)
          : Number(existing.enroll_ssf) === 1
        : Number(existing.enroll_ssf) === 1,
      enrollEpf: isAdmin
        ? body.enrollEpf !== undefined
          ? Boolean(body.enrollEpf)
          : Number(existing.enroll_epf) === 1
        : Number(existing.enroll_epf) === 1,
      citMonthlyAmount: isAdmin
        ? body.citMonthlyAmount !== undefined
          ? Number(body.citMonthlyAmount)
          : Number(existing.cit_monthly_amount || 0)
        : Number(existing.cit_monthly_amount || 0),
      bankName: body.bankName ?? existing.bank_name,
      bankBranch: body.bankBranch ?? existing.bank_branch,
      bankAccountNumber: body.bankAccountNumber ?? existing.bank_account_number,
      taxIdNumber: isAdmin ? (body.panNumber ?? body.taxIdNumber ?? existing.tax_id_number) : existing.tax_id_number,
    });

    await logAudit({
      userId: req.user.userId,
      action: 'EMPLOYEE_UPDATED',
      entityName: 'employees',
      entityId: targetId,
      details: { updatedByRole: req.user.role },
    });

    if (isAdmin && existing.user_id && Number(existing.user_id) !== Number(req.user.userId)) {
      createNotification({
        userId: existing.user_id,
        title: 'Employee Profile Updated',
        message: 'Your administrator updated your employee profile or statutory/bank information.',
        category: 'profile',
        entityType: 'employees',
        entityId: targetId,
        createdBy: req.user.userId,
      });
    }

    const updated = await getEmployeeById(targetId);
    res.json({ employee: updated });
  } catch (err) {
    next(err);
  }
}

export async function toggleEmployeeStatus(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    const isActive = Boolean(req.body?.isActive);
    await withTransaction(async (tx) => {
      await setEmployeeActiveStatus({ tx, employeeId: targetId, isActive });
      await logAudit({
        userId: req.user.userId,
        action: isActive ? 'EMPLOYEE_REACTIVATED' : 'EMPLOYEE_DEACTIVATED',
        entityName: 'employees',
        entityId: targetId,
        tx,
      });
    });
    const updated = await getEmployeeById(targetId);
    res.json({ employee: updated });
  } catch (err) {
    next(err);
  }
}

export async function getSalaryStructures(req, res, next) {
  try {
    const requestedEmpId = req.query.employeeId ? Number(req.query.employeeId) : null;
    if (req.user.role !== 'admin') {
      const structures = await listSalaryStructures(req.user.employeeId);
      return res.json({ salaryStructures: structures });
    }
    const structures = await listSalaryStructures(requestedEmpId);
    res.json({ salaryStructures: structures });
  } catch (err) {
    next(err);
  }
}

export async function postSalaryStructure(req, res, next) {
  try {
    const employeeId = Number(req.params.employeeId);
    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      throw new HttpError(400, 'Invalid employee ID');
    }
    const parsed = salaryStructureSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid salary structure');
    }

    const targetAccount = await findUserByEmployeeId(employeeId);
    if (!targetAccount) {
      throw new HttpError(404, 'Employee not found');
    }

    const newAllowances =
      Number(parsed.data.housingAllowance || 0) +
      Number(parsed.data.transportAllowance || 0) +
      Number(parsed.data.medicalAllowance || 0) +
      Number(parsed.data.otherAllowances || 0);

    const revision = await withTransaction(async (tx) => {
      const result = await updateSalaryStructure({
        tx,
        employeeId,
        salary: parsed.data,
        updatedByUserId: req.user.userId,
        changeRemarks: parsed.data.remarks ? parsed.data.remarks.trim() : null,
      });
      await logAudit({
        userId: req.user.userId,
        action: 'SALARY_STRUCTURE_UPDATED',
        entityName: 'salary_structures',
        entityId: result.id,
        details: {
          employeeId,
          effectiveFrom: parsed.data.effectiveFrom,
          previousBasicSalary: result.previousBasic,
          newBasicSalary: parsed.data.basicSalary,
          previousAllowancesTotal: result.previousAllowances,
          newAllowancesTotal: newAllowances,
          remarks: parsed.data.remarks || null,
        },
        tx,
      });
      createNotification({
        userId: targetAccount.id,
        title: 'Salary Structure Updated',
        message: `Your salary structure was updated effective ${parsed.data.effectiveFrom} (Basic: NPR ${Number(parsed.data.basicSalary).toLocaleString()}).`,
        category: 'salary',
        entityType: 'salary_structures',
        entityId: result.id,
        createdBy: req.user.userId,
        tx,
      });
      return result;
    });

    res.status(201).json({ structureId: revision.id });
  } catch (err) {
    next(err);
  }
}

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export async function resetEmployeePassword(req, res, next) {
  try {
    const employeeId = Number(req.params.id);
    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      throw new HttpError(400, 'Invalid employee ID');
    }
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid password');
    }

    const account = await findUserByEmployeeId(employeeId);
    if (!account) {
      throw new HttpError(404, 'Employee account not found');
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await updateUserPasswordHash(account.id, passwordHash);
    await markPasswordResetRequestsResolved(account.id, req.user.userId);
    await logAudit({
      userId: req.user.userId,
      action: 'EMPLOYEE_PASSWORD_RESET',
      entityName: 'users',
      entityId: account.id,
      details: { employeeId, employeeCode: account.employee_code },
    });

    res.json({ message: 'Employee password reset successfully' });
  } catch (err) {
    next(err);
  }
}
