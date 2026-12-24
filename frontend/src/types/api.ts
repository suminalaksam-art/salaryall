export type UserRole = 'admin' | 'employee';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  employeeId: number | null;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

export interface Department {
  id: number;
  name: string;
  description: string | null;
  employee_count?: number;
}

export interface Designation {
  id: number;
  title: string;
  level_order: number;
}

export interface EmployeeRecord {
  id: number;
  user_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  role: UserRole;
  is_active: number;
  phone: string;
  address: string;
  hire_date: string;
  department_id: number;
  designation_id: number;
  department_name: string;
  designation_title: string;
  employment_status: 'active' | 'on_leave' | 'terminated';
  marital_status: 'single' | 'married';
  pan_number: string | null;
  ssf_number: string | null;
  epf_number: string | null;
  cit_number: string | null;
  enroll_ssf: number;
  enroll_epf: number;
  cit_monthly_amount: number;
  bank_name: string;
  bank_branch: string | null;
  bank_account_number: string;
  tax_id_number: string;
  basic_salary: number;
  housing_allowance: number;
  transport_allowance: number;
  medical_allowance: number;
  other_allowances: number;
  provident_fund_percent: number;
}

export interface TaxSlab {
  id: number;
  slab_name: string;
  marital_status: 'single' | 'married';
  min_annual_income: number;
  max_annual_income: number | null;
  tax_rate_percent: number;
  fiscal_year?: string;
  effective_from?: string;
  effective_to?: string | null;
  is_active: number;
}

export interface PayrollSettings {
  id: number;
  company_name: string;
  company_pan: string;
  company_ssf_code: string;
  fiscal_year: string;
  calendar_mode: 'BS' | 'AD';
  current_bs_year: number;
  current_bs_month: number;
  working_days_per_month: number;
  overtime_multiplier: number;
  ssf_employee_percent: number;
  ssf_employer_percent: number;
  epf_employee_percent: number;
  epf_employer_percent: number;
  cit_max_annual_limit: number;
  dashain_bonus_enabled: number;
  dashain_bonus_month_bs: number;
  dashain_bonus_multiplier: number;
  default_allowance_housing: number;
  default_allowance_transport: number;
  default_allowance_medical: number;
  default_bank_format: string;
  language?: 'en' | 'ne';
  date_format?: 'BS' | 'AD' | 'BOTH';
}

export interface SalaryAdvance {
  id: number;
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name: string;
  title: string;
  advance_type: 'peski' | 'loan';
  total_amount: number;
  monthly_installment: number;
  remaining_balance: number;
  issue_date: string;
  status: 'active' | 'settled' | 'paused';
  remarks: string | null;
}

export interface AttendanceRecord {
  id: number;
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  attendance_date: string;
  check_in: string | null;
  check_out: string | null;
  status: 'present' | 'absent' | 'half_day' | 'late' | 'holiday' | 'on_leave';
  overtime_hours: number;
  overtime_status?: 'none' | 'pending' | 'approved' | 'rejected';
  overtime_approved_by?: number | null;
  overtime_approved_at?: string | null;
  overtime_approved_by_email?: string | null;
  overtime_approved_by_name?: string | null;
  overtime_remarks?: string | null;
  overtime_payroll_id?: number | null;
  overtime_payroll_status?: 'draft' | 'finalized' | 'paid' | null;
  overtime_payroll_month?: number | null;
  overtime_payroll_year?: number | null;
  remarks: string | null;
}

export interface LeaveType {
  id: number;
  name: string;
  default_days_per_year: number;
  is_paid: number;
}

export interface LeaveBalance {
  id: number;
  employee_id: number;
  leave_type_id: number;
  leave_type_name: string;
  is_paid: number;
  leave_year: number;
  allocated_days: number;
  used_days: number;
}

export interface LeaveRequest {
  id: number;
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  leave_type_id: number;
  leave_type_name: string;
  is_paid: number;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  reviewed_by_email?: string | null;
  reviewed_by_name?: string | null;
  review_remarks?: string | null;
  created_at: string;
}

export interface PayrollRecord {
  id: number;
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  pan_number?: string | null;
  tax_id_number?: string | null;
  marital_status?: 'single' | 'married';
  ssf_number?: string | null;
  epf_number?: string | null;
  cit_number?: string | null;
  bank_name?: string | null;
  bank_branch?: string | null;
  bank_account_number?: string | null;
  department_name: string;
  designation_title: string;
  pay_month: number;
  pay_year: number;
  bs_year?: number | null;
  bs_month?: number | null;
  working_days: number;
  unpaid_leave_days: number;
  basic_salary: number;
  total_allowances: number;
  overtime_hours?: number;
  overtime_hourly_rate?: number;
  overtime_multiplier?: number;
  overtime_pay: number;
  total_bonuses: number;
  gross_salary: number;
  tax_deduction: number;
  unpaid_leave_deduction: number;
  ssf_employee?: number;
  ssf_employer?: number;
  epf_employee?: number;
  epf_employer?: number;
  cit_deduction?: number;
  advance_deduction?: number;
  other_deductions: number;
  net_salary: number;
  status: 'draft' | 'finalized' | 'paid';
  payslip_id: number | null;
  payslip_number: string | null;
  payment_id?: number | null;
  payment_method?: 'bank_transfer' | 'cheque' | 'cash' | 'esewa' | null;
  payment_reference?: string | null;
  payment_date?: string | null;
  latest_esewa_status?: 'pending' | 'complete' | 'failed' | 'cancelled' | 'verification_failed' | null;
  latest_esewa_ref_id?: string | null;
  created_at?: string;
}

export interface PayrollPreviewEmployee {
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name: string;
  employment_status: 'active' | 'on_leave' | 'terminated';
  has_salary_structure: boolean;
  eligible: boolean;
  ineligible_reason: string | null;
  existing_payroll_id: number | null;
  existing_status: 'draft' | 'finalized' | 'paid' | null;
  approved_ot_hours: number;
  pending_ot_hours: number;
  rejected_ot_hours: number;
  est_overtime_hourly_rate: number;
  est_overtime_pay: number;
  est_gross: number;
  est_net: number;
}

export interface PayrollPeriodPreview {
  fiscalYear: string;
  bsYear: number;
  bsMonth: number;
  bsLabel: string;
  adYear: number;
  adMonth: number;
  periodStatus: 'not_generated' | 'draft' | 'partial' | 'finalized' | 'paid';
  eligibleCount: number;
  existingCount: number;
  existingDraftCount: number;
  existingFinalizedCount: number;
  existingPaidCount: number;
  missingCount: number;
  count: number;
  totals: {
    basic: number;
    allowances: number;
    overtimePay: number;
    bonuses: number;
    overtime: number;
    gross: number;
    tax: number;
    statutory: number;
    lopAndPeski: number;
    net: number;
  };
  employees: PayrollPreviewEmployee[];
}

export interface PayslipDetail extends PayrollRecord {
  payslip_id: number;
  payslip_number: string;
  generated_at: string;
  bank_name: string;
  bank_account_number: string;
}

export interface PaymentRecord {
  id: number;
  payroll_id: number;
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name: string;
  amount_paid: number;
  payment_method: 'bank_transfer' | 'cheque' | 'cash' | 'esewa';
  transaction_reference: string;
  payment_date: string;
  pay_month: number;
  pay_year: number;
  bs_month?: number | null;
  bs_year?: number | null;
  payslip_id?: number | null;
  payslip_number?: string | null;
  bank_name?: string | null;
  bank_account_number?: string | null;
}

export interface EsewaInitiateResponse {
  testMode: boolean;
  formUrl: string;
  transactionUuid: string;
  payrollId: number;
  amount: string;
  employeeName: string;
  employeeCode: string;
  fields: Record<string, string>;
}

export interface EsewaTransactionStatus {
  id: number;
  payroll_id: number;
  transaction_uuid: string;
  product_code: string;
  expected_amount: number;
  status: 'pending' | 'complete' | 'failed' | 'cancelled' | 'verification_failed';
  ref_id: string | null;
  esewa_status: string | null;
  payment_id: number | null;
  payroll_status: 'draft' | 'finalized' | 'paid';
  created_at: string;
  updated_at: string;
}

export type DisbursementStatus = 'finalized' | 'processing' | 'paid' | 'failed' | 'cancelled';

export interface DisbursementConfig {
  mode: 'simulated' | 'live';
  isSimulated: boolean;
  providerName: string;
  configured: boolean;
  supportedMethods: Array<'bank_transfer' | 'cheque' | 'cash'>;
}

export interface ReadyDisbursementItem {
  payroll_id: number;
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name: string;
  designation_title: string;
  pay_month: number;
  pay_year: number;
  bs_month: number | null;
  bs_year: number | null;
  period_label: string;
  gross_salary: number;
  net_salary: number;
  payroll_status: 'finalized';
  disbursement_status: DisbursementStatus;
  bank_name: string | null;
  bank_branch: string | null;
  bank_account_masked: string | null;
  bank_details_ref: string | null;
  bank_valid: boolean;
  bank_errors: string[];
  payslip_id: number | null;
  payslip_number: string | null;
  latest_disbursement_id: number | null;
  latest_transaction_reference: string | null;
  latest_failure_reason: string | null;
  latest_attempt_number: number;
  finalized_at: string | null;
}

export interface DisbursementRecord {
  id: number;
  batch_id: number | null;
  batch_reference: string | null;
  payroll_id: number;
  employee_id: number;
  payment_id: number | null;
  amount: number;
  payment_method: 'bank_transfer' | 'cheque' | 'cash' | 'esewa';
  provider_name: string;
  mode: 'simulated' | 'live' | 'manual';
  bank_name: string | null;
  bank_branch: string | null;
  bank_account_masked: string | null;
  bank_details_ref: string | null;
  transaction_reference: string;
  provider_reference: string | null;
  payment_date: string;
  status: DisbursementStatus;
  failure_reason: string | null;
  retry_of_id: number | null;
  attempt_number: number;
  settled_at: string | null;
  created_at: string;
  updated_at: string;
  pay_month: number;
  pay_year: number;
  bs_month: number | null;
  bs_year: number | null;
  period_label: string;
  payroll_status: 'draft' | 'finalized' | 'paid';
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name: string;
  payslip_id: number | null;
  payslip_number: string | null;
  initiated_by_email?: string | null;
  source: 'disbursement' | 'direct_payment';
  can_retry: boolean;
  can_cancel: boolean;
}

export interface DisbursementBatch {
  id: number;
  batch_reference: string;
  payment_method: 'bank_transfer' | 'cheque' | 'cash' | 'esewa';
  provider_name: string;
  mode: 'simulated' | 'live';
  total_employees: number;
  total_amount: number;
  success_count: number;
  failed_count: number;
  cancelled_count: number;
  processing_count: number;
  status: 'processing' | 'completed' | 'partial' | 'failed' | 'cancelled';
  initiated_by_email?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeSalaryStatus {
  payroll_id: number;
  period_label: string;
  pay_month: number;
  pay_year: number;
  bs_month: number | null;
  bs_year: number | null;
  amount: number;
  gross_salary: number;
  payment_status: DisbursementStatus;
  payment_date: string | null;
  payment_method: string | null;
  transaction_reference: string | null;
  failure_reason: string | null;
  bank_name: string | null;
  bank_account_masked: string | null;
  payslip_id: number | null;
  payslip_number: string | null;
}

export interface PayrollDetailLine {
  id: number;
  payroll_id: number;
  component_code: string;
  component_name: string;
  component_type: 'earning' | 'deduction' | 'employer_contribution';
  amount: number;
  remarks?: string | null;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  actor_email: string;
  action: string;
  entity_name: string;
  entity_id: number | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface NotificationRecord {
  id: number;
  user_id: number | null;
  target_role: 'admin' | 'employee' | 'all' | null;
  title: string;
  message: string;
  category: 'leave' | 'salary' | 'payslip' | 'payment' | 'profile' | 'attendance' | 'general';
  entity_type: string | null;
  entity_id: number | null;
  is_read: number;
  created_at: string;
}

export interface UpdateStatusPayload {
  state: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'dev-disabled' | 'error';
  version?: string;
  releaseDate?: string;
  releaseNotes?: string;
  percent?: number;
  bytesPerSecond?: number;
  transferred?: number;
  total?: number;
  message?: string;
}

declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      getAppVersion: () => Promise<string>;
      getLocalServerUrl?: () => Promise<string | null>;
      checkForUpdates: () => Promise<unknown>;
      downloadUpdate: () => Promise<unknown>;
      quitAndInstall: () => Promise<void>;
      onUpdateStatus: (cb: (status: UpdateStatusPayload) => void) => () => void;
      savePdfFile: (
        filename: string,
        arrayBuffer: ArrayBuffer
      ) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string }>;
    };
  }
}
