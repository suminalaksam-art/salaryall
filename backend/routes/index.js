import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  bootstrapAdmin,
  changePassword,
  getSetupStatus,
  login,
  me,
} from '../controllers/authController.js';
import {
  applyLeave,
  cancelOwnLeave,
  getAttendance,
  getLeaveMetadata,
  getLeaveRequests,
  markAttendance,
  reviewLeave,
} from '../controllers/attendanceLeaveController.js';
import {
  getAllEmployees,
  getEmployeeDetail,
  getSalaryStructures,
  onboardEmployee,
  postSalaryStructure,
  toggleEmployeeStatus,
  updateEmployee,
} from '../controllers/employeeController.js';
import {
  exportPayrollCsv,
  getAuditLogs,
  getDashboardSummary,
  getDepartments,
  getDesignations,
  getTaxSlabs,
  postDepartment,
  postDesignation,
  removeDepartment,
} from '../controllers/orgController.js';
import {
  downloadPayslipPdf,
  getBonusesDeductions,
  getPayrolls,
  getPayslipDetail,
  getPayslips,
  patchFinalizePayroll,
  postBonus,
  postDeduction,
  postGeneratePayroll,
  postPayment,
  putAdjustPayroll,
} from '../controllers/payrollController.js';
import { requireRole, verifyToken } from '../middleware/authMiddleware.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

// Public Health & Auth Setup
router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'salaryall-api' });
});
router.get('/auth/setup-status', getSetupStatus);
router.post('/auth/bootstrap-admin', authLimiter, bootstrapAdmin);
router.post('/auth/login', authLimiter, login);

// Authenticated Session Routes
router.get('/auth/me', verifyToken, me);
router.put('/auth/change-password', verifyToken, changePassword);

// Organization & Reports
router.get('/departments', verifyToken, getDepartments);
router.post('/departments', verifyToken, requireRole('admin'), postDepartment);
router.delete('/departments/:id', verifyToken, requireRole('admin'), removeDepartment);

router.get('/designations', verifyToken, getDesignations);
router.post('/designations', verifyToken, requireRole('admin'), postDesignation);

router.get('/tax-slabs', verifyToken, getTaxSlabs);
router.get('/audit-logs', verifyToken, requireRole('admin'), getAuditLogs);
router.get('/reports/dashboard', verifyToken, requireRole('admin'), getDashboardSummary);
router.get('/reports/payroll.csv', verifyToken, requireRole('admin'), exportPayrollCsv);

// Employees & Salary Structures
router.get('/employees', verifyToken, requireRole('admin'), getAllEmployees);
router.post('/employees', verifyToken, requireRole('admin'), onboardEmployee);
router.get('/employees/:id', verifyToken, getEmployeeDetail);
router.put('/employees/:id', verifyToken, updateEmployee);
router.patch('/employees/:id/status', verifyToken, requireRole('admin'), toggleEmployeeStatus);

router.get('/salary-structures', verifyToken, getSalaryStructures);
router.post('/salary-structures/:employeeId', verifyToken, requireRole('admin'), postSalaryStructure);

// Attendance & Leaves
router.get('/attendance', verifyToken, getAttendance);
router.post('/attendance', verifyToken, markAttendance);

router.get('/leaves/meta', verifyToken, getLeaveMetadata);
router.get('/leaves', verifyToken, getLeaveRequests);
router.post('/leaves', verifyToken, applyLeave);
router.patch('/leaves/:id/review', verifyToken, requireRole('admin'), reviewLeave);
router.patch('/leaves/:id/cancel', verifyToken, cancelOwnLeave);

// Payroll, Bonuses, Deductions, Payments & Payslips
router.get('/payroll', verifyToken, getPayrolls);
router.post('/payroll/generate', verifyToken, requireRole('admin'), postGeneratePayroll);
router.put('/payroll/:id/adjust', verifyToken, requireRole('admin'), putAdjustPayroll);
router.patch('/payroll/finalize', verifyToken, requireRole('admin'), patchFinalizePayroll);
router.post('/payments', verifyToken, requireRole('admin'), postPayment);

router.get('/adjustments', verifyToken, requireRole('admin'), getBonusesDeductions);
router.post('/bonuses', verifyToken, requireRole('admin'), postBonus);
router.post('/deductions', verifyToken, requireRole('admin'), postDeduction);

router.get('/payslips', verifyToken, getPayslips);
router.get('/payslips/:id', verifyToken, getPayslipDetail);
router.get('/payslips/:id/pdf', verifyToken, downloadPayslipPdf);

export default router;
