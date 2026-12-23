import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { signAuthToken } from '../middleware/authMiddleware.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  createBootstrapAdmin,
  createPasswordResetRequest,
  findUserById,
  findUserByIdentifier,
  hasAnyAdminUser,
  updateUserLastLogin,
  updateUserPasswordHash,
} from '../models/authModel.js';
import { logAudit } from '../services/auditService.js';

const loginSchema = z
  .object({
    identifier: z.string().min(2).max(160).optional(),
    email: z.string().min(2).max(160).optional(),
    password: z.string().min(1),
    selectedRole: z.enum(['admin', 'employee']).optional(),
  })
  .refine((data) => Boolean((data.identifier || data.email || '').trim()), {
    message: 'Email or Employee ID is required',
  });

const forgotPasswordSchema = z.object({
  identifier: z.string().min(2).max(160),
  selectedRole: z.enum(['admin', 'employee']).optional(),
});

const bootstrapSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export async function ensureEnvConfiguredAdmin() {
  const envPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  if (!envPass) return;
  const exists = await hasAnyAdminUser();
  if (exists) return;

  const email = process.env.ADMIN_INITIAL_EMAIL?.trim() || 'admin@salaryall.local';
  const passwordHash = await bcrypt.hash(envPass, 10);
  await withTransaction(async (tx) => {
    await createBootstrapAdmin({
      tx,
      email,
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
    });
  });
}

export async function getSetupStatus(_req, res, next) {
  try {
    await ensureEnvConfiguredAdmin();
    const adminExists = await hasAnyAdminUser();
    res.json({
      needsAdminSetup: !adminExists,
      storageMode: 'sqlite',
    });
  } catch (err) {
    next(err);
  }
}

export async function bootstrapAdmin(req, res, next) {
  try {
    if (process.env.ADMIN_INITIAL_PASSWORD?.trim()) {
      throw new HttpError(403, 'Admin account is managed via environment configuration');
    }

    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid setup input');
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await withTransaction(async (tx) => {
      const result = await createBootstrapAdmin({
        tx,
        email: parsed.data.email,
        passwordHash,
        firstName: parsed.data.firstName.trim(),
        lastName: parsed.data.lastName.trim(),
      });
      if (!result) {
        throw new HttpError(403, 'Administrator account has already been initialized');
      }
      await logAudit({
        userId: result.userId,
        action: 'ADMIN_BOOTSTRAP_CREATED',
        entityName: 'users',
        entityId: result.userId,
        details: { email: result.email },
        tx,
      });
      return result;
    });

    const token = signAuthToken({
      userId: created.userId,
      email: created.email,
      role: 'admin',
      employeeId: created.employeeId,
    });

    res.status(201).json({
      token,
      user: {
        id: created.userId,
        email: created.email,
        role: 'admin',
        employeeId: created.employeeId,
        firstName: parsed.data.firstName.trim(),
        lastName: parsed.data.lastName.trim(),
        employeeCode: 'EMP-001',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    await ensureEnvConfiguredAdmin();
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Valid credentials are required');
    }

    const identifier = String(parsed.data.identifier || parsed.data.email || '').trim();
    const user = await findUserByIdentifier(identifier);
    if (!user || !user.password_hash) {
      throw new HttpError(401, 'Invalid email / Employee ID or password');
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      throw new HttpError(401, 'Invalid email / Employee ID or password');
    }

    if (Number(user.is_active) !== 1) {
      throw new HttpError(
        403,
        'This account is deactivated. Please ask your Admin to reactivate it.'
      );
    }

    // Strict server-side role verification against the database account role
    const selectedRole = parsed.data.selectedRole;
    if (selectedRole && user.role !== selectedRole) {
      await logAudit({
        userId: user.id,
        action: 'LOGIN_ROLE_MISMATCH',
        entityName: 'users',
        entityId: user.id,
        details: { selectedRole, actualRole: user.role },
      });
      const roleLabel = user.role === 'admin' ? 'Admin' : 'Employee';
      throw new HttpError(
        403,
        `This account is registered as ${roleLabel}. Please switch to the ${roleLabel} option and sign in again.`
      );
    }

    await updateUserLastLogin(user.id);
    await logAudit({
      userId: user.id,
      action: 'USER_LOGIN',
      entityName: 'users',
      entityId: user.id,
      details: { role: user.role },
    });

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      employeeId: user.employee_id ?? null,
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        employeeId: user.employee_id ?? null,
        firstName: user.first_name ?? '',
        lastName: user.last_name ?? '',
        employeeCode: user.employee_code ?? '',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await findUserById(req.user.userId);
    if (!user || Number(user.is_active) !== 1) {
      throw new HttpError(401, 'Account not found or inactive');
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        employeeId: user.employee_id ?? null,
        firstName: user.first_name ?? '',
        lastName: user.last_name ?? '',
        employeeCode: user.employee_code ?? '',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid password input');
    }

    const user = await findUserById(req.user.userId);
    if (!user) throw new HttpError(404, 'User not found');

    const matches = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
    if (!matches) {
      throw new HttpError(401, 'Current password is incorrect');
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await updateUserPasswordHash(user.id, newHash);
    await logAudit({
      userId: user.id,
      action: 'PASSWORD_CHANGED',
      entityName: 'users',
      entityId: user.id,
    });

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'Enter your email address or Employee ID');
    }

    const identifier = parsed.data.identifier.trim();
    const matchedUser = await findUserByIdentifier(identifier);
    const requestId = await createPasswordResetRequest({
      identifier,
      userId: matchedUser?.id ?? null,
      selectedRole: parsed.data.selectedRole ?? null,
    });

    await logAudit({
      userId: matchedUser?.id ?? null,
      action: 'PASSWORD_RESET_REQUESTED',
      entityName: 'password_reset_requests',
      entityId: requestId,
      details: { selectedRole: parsed.data.selectedRole ?? null },
    });

    // Always return the same neutral message so account existence is never leaked
    res.json({
      message:
        'If an active account matches that Email or Employee ID, your reset request has been logged for your company administrator.',
    });
  } catch (err) {
    next(err);
  }
}
