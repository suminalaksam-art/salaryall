import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';
import {
  bootstrapAdmin,
  changePassword,
  forgotPassword,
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
  reviewOvertime,
} from '../controllers/attendanceLeaveController.js';
import {
  getAllEmployees,
  getEmployeeDetail,
  getSalaryStructures,
  onboardEmployee,
  postSalaryStructure,
  resetEmployeePassword,
  toggleEmployeeStatus,
  updateEmployee,
} from '../controllers/employeeController.js';
import {
  exportPayrollCsv,
  getAuditLogs,
  getCompany,
  getDashboardSummary,
  getDepartments,
  getDesignations,
  getNotifications,
  getPasswordResetRequests,
  getSettings,
  getTaxSlabs,
  patchAllNotificationsRead,
  patchNotificationRead,
  postDepartment,
  postDesignation,
  postTaxSlab,
  putSettings,
  putTaxSlab,
  removeDepartment,
  removeTaxSlab,
} from '../controllers/orgController.js';
import {
  downloadBulkPayslipsPdf,
  downloadPayslipPdf,
  getAdvances,
  getBonusesDeductions,
  getPayments,
  getPayrollDetails,
  getPayrolls,
  getPayslipDetail,
  getPayslips,
  getSalaryComponents,
  patchAdvanceStatus,
  patchFinalizePayroll,
  postAdvance,
  postBonus,
  postDeduction,
  postGeneratePayroll,
  postPayment,
  postPayrollCorrection,
  postPreviewPayroll,
  postSimulateTds,
  putAdjustPayroll,
  removeAdvance,
} from '../controllers/payrollController.js';
import {
  getEsewaTransactionStatus,
  handleEsewaFailure,
  handleEsewaSuccess,
  initiateEsewaPayment,
} from '../controllers/esewaController.js';
import {
  getDisbursementBatches,
  getDisbursementConfig,
  getDisbursements,
  getReadyDisbursements,
  postBulkDisbursement,
  postCancelDisbursement,
  postInitiateDisbursement,
  postRetryDisbursement,
} from '../controllers/disbursementController.js';
import { requireRole, verifyToken } from '../middleware/authMiddleware.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Public Health, Proposal PDF & Auth Setup
router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'salaryall-api' });
});
router.get('/proposal/pdf', (_req, res) => {
  const proposalPath = path.resolve(__dirname, '..', 'assets', 'SalaryPayroll_Project_Proposal.pdf');
  res.download(proposalPath, 'SalaryPayroll_Project_Proposal.pdf');
});
router.get('/auth/setup-status', getSetupStatus);
router.post('/auth/bootstrap-admin', authLimiter, bootstrapAdmin);
router.post('/auth/login', authLimiter, login);
router.post('/auth/forgot-password', authLimiter, forgotPassword);

// Authenticated Session Routes
router.get('/auth/me', verifyToken, me);
router.put('/auth/change-password', verifyToken, changePassword);

// Organization, Tax Slabs, Settings & Reports
router.get('/departments', verifyToken, getDepartments);
router.post('/departments', verifyToken, requireRole('admin'), postDepartment);
router.delete('/departments/:id', verifyToken, requireRole('admin'), removeDepartment);

router.get('/designations', verifyToken, getDesignations);
router.post('/designations', verifyToken, requireRole('admin'), postDesignation);

router.get('/tax-slabs', verifyToken, getTaxSlabs);
router.post('/tax-slabs', verifyToken, requireRole('admin'), postTaxSlab);
router.put('/tax-slabs/:id', verifyToken, requireRole('admin'), putTaxSlab);
router.delete('/tax-slabs/:id', verifyToken, requireRole('admin'), removeTaxSlab);

router.get('/settings', verifyToken, getSettings);
router.put('/settings', verifyToken, requireRole('admin'), putSettings);
router.get('/companies/current', verifyToken, getCompany);

router.get('/audit-logs', verifyToken, requireRole('admin'), getAuditLogs);
router.get('/password-reset-requests', verifyToken, requireRole('admin'), getPasswordResetRequests);
router.get('/notifications', verifyToken, getNotifications);
router.patch('/notifications/read-all', verifyToken, patchAllNotificationsRead);
router.patch('/notifications/:id/read', verifyToken, patchNotificationRead);
router.get('/reports/dashboard', verifyToken, requireRole('admin'), getDashboardSummary);
router.get('/reports/payroll.csv', verifyToken, requireRole('admin'), exportPayrollCsv);

// Employees & Salary Structures
router.get('/employees', verifyToken, requireRole('admin'), getAllEmployees);
router.post('/employees', verifyToken, requireRole('admin'), onboardEmployee);
router.get('/employees/:id', verifyToken, getEmployeeDetail);
router.put('/employees/:id', verifyToken, updateEmployee);
router.patch('/employees/:id/status', verifyToken, requireRole('admin'), toggleEmployeeStatus);
router.patch('/employees/:id/reset-password', verifyToken, requireRole('admin'), resetEmployeePassword);

router.get('/salary-structures', verifyToken, getSalaryStructures);
router.post('/salary-structures/:employeeId', verifyToken, requireRole('admin'), postSalaryStructure);
router.get('/salary-components', verifyToken, getSalaryComponents);

// Attendance & Leaves
router.get('/attendance', verifyToken, getAttendance);
router.post('/attendance', verifyToken, markAttendance);
router.patch('/attendance/:id/overtime', verifyToken, requireRole('admin'), reviewOvertime);

router.get('/leaves/meta', verifyToken, getLeaveMetadata);
router.get('/leaves', verifyToken, getLeaveRequests);
router.post('/leaves', verifyToken, applyLeave);
router.patch('/leaves/:id/review', verifyToken, requireRole('admin'), reviewLeave);
router.patch('/leaves/:id/cancel', verifyToken, cancelOwnLeave);

// Payroll, Advances (Peski), Bonuses, Deductions, Payments & Payslips
router.get('/payroll', verifyToken, getPayrolls);
router.post('/payroll/preview', verifyToken, requireRole('admin'), postPreviewPayroll);
router.post('/payroll/simulate-tds', verifyToken, requireRole('admin'), postSimulateTds);
router.get('/payroll/:id/details', verifyToken, getPayrollDetails);
router.post('/payroll/generate', verifyToken, requireRole('admin'), postGeneratePayroll);
router.put('/payroll/:id/adjust', verifyToken, requireRole('admin'), putAdjustPayroll);
router.post('/payroll/:id/correction', verifyToken, requireRole('admin'), postPayrollCorrection);
router.patch('/payroll/finalize', verifyToken, requireRole('admin'), patchFinalizePayroll);
router.get('/payments', verifyToken, getPayments);
router.post('/payments', verifyToken, requireRole('admin'), postPayment);
router.post('/payments/esewa/initiate', verifyToken, requireRole('admin'), initiateEsewaPayment);
router.get('/payments/esewa/transactions/:transactionUuid', verifyToken, requireRole('admin'), getEsewaTransactionStatus);
router.get('/payments/esewa/success', handleEsewaSuccess);
router.get('/payments/esewa/failure', handleEsewaFailure);

// Salary Disbursement Module (post-finalization individual, bulk, retry & history)
router.get('/disbursements/config', verifyToken, requireRole('admin'), getDisbursementConfig);
router.get('/disbursements/ready', verifyToken, requireRole('admin'), getReadyDisbursements);
router.get('/disbursements/batches', verifyToken, requireRole('admin'), getDisbursementBatches);
router.get('/disbursements', verifyToken, getDisbursements);
router.post('/disbursements/initiate', verifyToken, requireRole('admin'), postInitiateDisbursement);
router.post('/disbursements/bulk', verifyToken, requireRole('admin'), postBulkDisbursement);
router.post('/disbursements/:id/retry', verifyToken, requireRole('admin'), postRetryDisbursement);
router.post('/disbursements/:id/cancel', verifyToken, requireRole('admin'), postCancelDisbursement);

router.get('/adjustments', verifyToken, requireRole('admin'), getBonusesDeductions);
router.post('/bonuses', verifyToken, requireRole('admin'), postBonus);
router.post('/deductions', verifyToken, requireRole('admin'), postDeduction);

router.get('/advances', verifyToken, requireRole('admin'), getAdvances);
router.post('/advances', verifyToken, requireRole('admin'), postAdvance);
router.patch('/advances/:id', verifyToken, requireRole('admin'), patchAdvanceStatus);
router.delete('/advances/:id', verifyToken, requireRole('admin'), removeAdvance);

router.get('/payslips', verifyToken, getPayslips);
router.get('/payslips/bulk/pdf', verifyToken, requireRole('admin'), downloadBulkPayslipsPdf);
router.get('/payslips/:id', verifyToken, getPayslipDetail);
router.get('/payslips/:id/pdf', verifyToken, downloadPayslipPdf);

export default router;
