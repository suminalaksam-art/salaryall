import { z } from 'zod';
import { withTransaction } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  cancelLeaveRequest,
  createLeaveRequest,
  listAttendance,
  listLeaveBalances,
  listLeaveRequests,
  listLeaveTypes,
  reviewLeaveRequest,
  upsertAttendance,
} from '../models/attendanceLeaveModel.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { findUserByEmployeeId } from '../models/authModel.js';

const attendanceSchema = z.object({
  employeeId: z.coerce.number().int().positive().optional(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  status: z.enum(['present', 'absent', 'half_day', 'late', 'holiday', 'on_leave']).default('present'),
  overtimeHours: z.coerce.number().min(0).max(16).default(0),
  remarks: z.string().max(255).optional(),
});

const leaveApplySchema = z.object({
  leaveTypeId: z.coerce.number().int().positive(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalDays: z.coerce.number().positive().max(60),
  reason: z.string().min(3).max(500),
});

export async function getAttendance(req, res, next) {
  try {
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const employeeId =
      req.user.role === 'admin'
        ? req.query.employeeId
          ? Number(req.query.employeeId)
          : null
        : req.user.employeeId;

    const records = await listAttendance({ employeeId, month, year });
    res.json({ attendance: records });
  } catch (err) {
    next(err);
  }
}

export async function markAttendance(req, res, next) {
  try {
    const parsed = attendanceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid attendance payload');
    }

    const targetEmployeeId =
      req.user.role === 'admin' && parsed.data.employeeId
        ? parsed.data.employeeId
        : req.user.employeeId;

    if (!targetEmployeeId) {
      throw new HttpError(400, 'Employee ID is required');
    }

    // Employees can only mark their own attendance
    if (req.user.role !== 'admin' && targetEmployeeId !== req.user.employeeId) {
      throw new HttpError(403, 'Cannot mark attendance for another employee');
    }

    await upsertAttendance({
      employeeId: targetEmployeeId,
      attendanceDate: parsed.data.attendanceDate,
      checkIn: parsed.data.checkIn,
      checkOut: parsed.data.checkOut,
      status: parsed.data.status,
      overtimeHours: req.user.role === 'admin' ? parsed.data.overtimeHours : 0,
      remarks: parsed.data.remarks,
    });

    await logAudit({
      userId: req.user.userId,
      action: 'ATTENDANCE_RECORDED',
      entityName: 'attendance',
      entityId: targetEmployeeId,
      details: {
        date: parsed.data.attendanceDate,
        status: parsed.data.status,
        overtimeHours: req.user.role === 'admin' ? parsed.data.overtimeHours : 0,
      },
    });

    if (req.user.role === 'admin') {
      const targetUser = await findUserByEmployeeId(targetEmployeeId);
      if (targetUser && Number(targetUser.id) !== Number(req.user.userId)) {
        createNotification({
          userId: targetUser.id,
          title: 'Attendance Updated',
          message: `Your attendance for ${parsed.data.attendanceDate} was recorded as ${parsed.data.status.replace(/_/g, ' ')}.`,
          category: 'attendance',
          entityType: 'attendance',
          entityId: targetEmployeeId,
          createdBy: req.user.userId,
        });
      }
    }

    res.status(201).json({ message: 'Attendance recorded' });
  } catch (err) {
    next(err);
  }
}

export async function getLeaveMetadata(req, res, next) {
  try {
    const employeeId =
      req.user.role === 'admin' && req.query.employeeId
        ? Number(req.query.employeeId)
        : req.user.employeeId;

    const [leaveTypes, balances] = await Promise.all([
      listLeaveTypes(),
      employeeId ? listLeaveBalances(employeeId) : Promise.resolve([]),
    ]);

    res.json({ leaveTypes, balances });
  } catch (err) {
    next(err);
  }
}

export async function getLeaveRequests(req, res, next) {
  try {
    const employeeId = req.user.role === 'admin' ? null : req.user.employeeId;
    const leaveRequests = await listLeaveRequests({ employeeId });
    res.json({ leaveRequests });
  } catch (err) {
    next(err);
  }
}

export async function applyLeave(req, res, next) {
  try {
    if (!req.user.employeeId) {
      throw new HttpError(400, 'No employee profile linked to this account');
    }
    const parsed = leaveApplySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid leave request');
    }
    if (parsed.data.endDate < parsed.data.startDate) {
      throw new HttpError(400, 'End date cannot be earlier than start date');
    }

    const id = await createLeaveRequest({
      employeeId: req.user.employeeId,
      ...parsed.data,
    });

    await logAudit({
      userId: req.user.userId,
      action: 'LEAVE_APPLIED',
      entityName: 'leave_requests',
      entityId: id,
      details: {
        employeeId: req.user.employeeId,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        totalDays: parsed.data.totalDays,
      },
    });

    createNotification({
      targetRole: 'admin',
      title: 'New Leave Request',
      message: `${req.user.email} submitted a ${parsed.data.totalDays}-day leave request (${parsed.data.startDate} to ${parsed.data.endDate}).`,
      category: 'leave',
      entityType: 'leave_requests',
      entityId: id,
      createdBy: req.user.userId,
    });

    res.status(201).json({ id, message: 'Leave request submitted' });
  } catch (err) {
    next(err);
  }
}

export async function reviewLeave(req, res, next) {
  try {
    const id = Number(req.params.id);
    const status = req.body?.status;
    const reviewRemarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) : null;
    if (!['approved', 'rejected'].includes(status)) {
      throw new HttpError(400, 'Status must be approved or rejected');
    }

    const reviewed = await withTransaction(async (tx) => {
      const row = await reviewLeaveRequest({
        tx,
        leaveRequestId: id,
        status,
        reviewerUserId: req.user.userId,
        reviewRemarks,
      });
      if (!row) throw new HttpError(404, 'Leave request not found');

      await logAudit({
        userId: req.user.userId,
        action: status === 'approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        entityName: 'leave_requests',
        entityId: id,
        details: {
          employeeId: row.employee_id,
          totalDays: row.total_days,
          isPaid: Number(row.is_paid) === 1,
          remarks: reviewRemarks,
        },
        tx,
      });

      if (row.employee_user_id) {
        createNotification({
          userId: row.employee_user_id,
          title: status === 'approved' ? 'Leave Request Approved' : 'Leave Request Rejected',
          message: `Your ${row.leave_type_name} request (${row.start_date} to ${row.end_date}) was ${status}.${reviewRemarks ? ` Remarks: ${reviewRemarks}` : ''}`,
          category: 'leave',
          entityType: 'leave_requests',
          entityId: id,
          createdBy: req.user.userId,
          tx,
        });
      }
      return row;
    });

    res.json({ leaveRequest: reviewed });
  } catch (err) {
    next(err);
  }
}

export async function cancelOwnLeave(req, res, next) {
  try {
    const id = Number(req.params.id);
    const ok = await cancelLeaveRequest({
      leaveRequestId: id,
      employeeId: req.user.employeeId,
    });
    if (!ok) {
      throw new HttpError(404, 'Pending leave request not found for your account');
    }
    await logAudit({
      userId: req.user.userId,
      action: 'LEAVE_CANCELLED',
      entityName: 'leave_requests',
      entityId: id,
    });
    res.json({ message: 'Leave request cancelled' });
  } catch (err) {
    next(err);
  }
}
