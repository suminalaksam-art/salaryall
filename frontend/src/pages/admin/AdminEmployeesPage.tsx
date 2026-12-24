import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building,
  DollarSign,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import { Department, Designation, EmployeeRecord } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { maskBankAccountNumber } from '../../utils/bankMask';

export const AdminEmployeesPage: React.FC = () => {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [onboardOpen, setOnboardOpen] = useState(false);
  const [showInitialPassword, setShowInitialPassword] = useState(false);
  const [salaryTarget, setSalaryTarget] = useState<EmployeeRecord | null>(null);
  const [editTarget, setEditTarget] = useState<EmployeeRecord | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<EmployeeRecord | null>(null);

  const [form, setForm] = useState({
    email: '',
    password: '',
    role: 'employee' as 'employee' | 'admin',
    employeeCode: '',
    firstName: '',
    lastName: '',
    phone: '',
    hireDate: new Date().toISOString().slice(0, 10),
    departmentId: '1',
    designationId: '2',
    maritalStatus: 'single' as 'single' | 'married',
    panNumber: '',
    ssfNumber: '',
    epfNumber: '',
    citNumber: '',
    enrollSsf: true,
    enrollEpf: false,
    citMonthlyAmount: '0',
    bankName: 'Nepal SBI Bank',
    bankBranch: 'Kathmandu Main',
    bankAccountNumber: '',
    basicSalary: '45000',
    housingAllowance: '5000',
    transportAllowance: '2500',
    medicalAllowance: '1500',
    otherAllowances: '0',
    providentFundPercent: '10',
  });

  const [salaryForm, setSalaryForm] = useState({
    basicSalary: '0',
    housingAllowance: '0',
    transportAllowance: '0',
    medicalAllowance: '0',
    otherAllowances: '0',
    providentFundPercent: '10',
    effectiveFrom: new Date().toISOString().slice(0, 10),
    remarks: '',
  });

  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    departmentId: '1',
    designationId: '1',
    maritalStatus: 'single' as 'single' | 'married',
    panNumber: '',
    ssfNumber: '',
    epfNumber: '',
    citNumber: '',
    enrollSsf: true,
    enrollEpf: false,
    citMonthlyAmount: '0',
    bankName: '',
    bankBranch: '',
    bankAccountNumber: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, deptRes, desigRes] = await Promise.all([
        api.get<{ employees: EmployeeRecord[] }>('/employees'),
        api.get<{ departments: Department[] }>('/departments'),
        api.get<{ designations: Designation[] }>('/designations'),
      ]);
      setEmployees(empRes.data.employees);
      setDepartments(deptRes.data.departments);
      setDesignations(desigRes.data.designations);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load employees'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openOnboard = () => {
    const nextNum = employees.length + 1;
    setForm((prev) => ({
      ...prev,
      employeeCode: `EMP-${String(nextNum).padStart(3, '0')}`,
      departmentId: String(departments[0]?.id || 1),
      designationId: String(designations[1]?.id || designations[0]?.id || 1),
      email: '',
      password: '',
      firstName: '',
      lastName: '',
      panNumber: '',
      ssfNumber: '',
      epfNumber: '',
      citNumber: '',
      bankAccountNumber: '',
    }));
    setError('');
    setOnboardOpen(true);
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/employees', {
        ...form,
        departmentId: Number(form.departmentId),
        designationId: Number(form.designationId),
        citMonthlyAmount: Number(form.citMonthlyAmount || 0),
        basicSalary: Number(form.basicSalary),
        housingAllowance: Number(form.housingAllowance),
        transportAllowance: Number(form.transportAllowance),
        medicalAllowance: Number(form.medicalAllowance),
        otherAllowances: Number(form.otherAllowances),
        providentFundPercent: Number(form.providentFundPercent),
      });
      setOnboardOpen(false);
      setNotice('Staff profile onboarded with PAN, statutory enrollments, and salary structure.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Onboarding failed'));
    }
  };

  const openEditProfile = (emp: EmployeeRecord) => {
    setEditTarget(emp);
    setEditForm({
      firstName: emp.first_name,
      lastName: emp.last_name,
      phone: emp.phone || '',
      departmentId: String(emp.department_id),
      designationId: String(emp.designation_id),
      maritalStatus: emp.marital_status === 'married' ? 'married' : 'single',
      panNumber: emp.pan_number || emp.tax_id_number || '',
      ssfNumber: emp.ssf_number || '',
      epfNumber: emp.epf_number || '',
      citNumber: emp.cit_number || '',
      enrollSsf: Number(emp.enroll_ssf ?? 1) === 1,
      enrollEpf: Number(emp.enroll_epf ?? 0) === 1,
      citMonthlyAmount: String(emp.cit_monthly_amount || 0),
      bankName: emp.bank_name || '',
      bankBranch: emp.bank_branch || '',
      bankAccountNumber: emp.bank_account_number || '',
    });
    setError('');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setError('');
    try {
      await api.put(`/employees/${editTarget.id}`, {
        ...editForm,
        departmentId: Number(editForm.departmentId),
        designationId: Number(editForm.designationId),
        citMonthlyAmount: Number(editForm.citMonthlyAmount || 0),
      });
      setEditTarget(null);
      setNotice(`Updated profile & statutory details for ${editForm.firstName} ${editForm.lastName}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update staff profile'));
    }
  };

  const openSalaryUpdate = (emp: EmployeeRecord) => {
    setSalaryTarget(emp);
    setSalaryForm({
      basicSalary: String(emp.basic_salary),
      housingAllowance: String(emp.housing_allowance),
      transportAllowance: String(emp.transport_allowance),
      medicalAllowance: String(emp.medical_allowance),
      otherAllowances: String(emp.other_allowances),
      providentFundPercent: String(emp.provident_fund_percent),
      effectiveFrom: new Date().toISOString().slice(0, 10),
      remarks: '',
    });
    setError('');
  };

  const handleSalarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!salaryTarget) return;
    setError('');
    try {
      await api.post(`/salary-structures/${salaryTarget.id}`, {
        basicSalary: Number(salaryForm.basicSalary),
        housingAllowance: Number(salaryForm.housingAllowance),
        transportAllowance: Number(salaryForm.transportAllowance),
        medicalAllowance: Number(salaryForm.medicalAllowance),
        otherAllowances: Number(salaryForm.otherAllowances),
        providentFundPercent: Number(salaryForm.providentFundPercent),
        effectiveFrom: salaryForm.effectiveFrom,
        remarks: salaryForm.remarks.trim() || undefined,
      });
      setSalaryTarget(null);
      setNotice(
        `Updated salary structure for ${salaryTarget.first_name} ${salaryTarget.last_name}. Employee has been notified.`
      );
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update salary structure'));
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmToggle) return;
    const nextActive = confirmToggle.employment_status !== 'active';
    try {
      await api.patch(`/employees/${confirmToggle.id}/status`, { isActive: nextActive });
      setConfirmToggle(null);
      setNotice(`Updated status for ${confirmToggle.first_name} ${confirmToggle.last_name}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update employee status'));
    }
  };

  const filtered = employees.filter((emp) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(q) ||
      emp.employee_code.toLowerCase().includes(q) ||
      emp.email.toLowerCase().includes(q) ||
      (emp.pan_number || '').toLowerCase().includes(q) ||
      emp.department_name.toLowerCase().includes(q)
    );
  });

  const stats = useMemo(() => {
    const active = employees.filter((e) => e.employment_status === 'active');
    const ssfCount = active.filter((e) => Number(e.enroll_ssf) === 1).length;
    const epfOrCitCount = active.filter(
      (e) => Number(e.enroll_epf) === 1 || Number(e.cit_monthly_amount || 0) > 0
    ).length;
    const monthlyGross = active.reduce(
      (sum, e) =>
        sum +
        Number(e.basic_salary || 0) +
        Number(e.housing_allowance || 0) +
        Number(e.transport_allowance || 0) +
        Number(e.medical_allowance || 0) +
        Number(e.other_allowances || 0),
      0
    );
    return { activeCount: active.length, ssfCount, epfOrCitCount, monthlyGross };
  }, [employees]);

  const handleDownloadCsv = () => {
    ExportTable.toCsv({
      filename: `salarypayroll-employees-${new Date().toISOString().slice(0, 10)}.csv`,
      columns: [
        { header: 'Employee Code', accessor: (e) => e.employee_code },
        { header: 'Full Name', accessor: (e) => `${e.first_name} ${e.last_name}` },
        { header: 'PAN', accessor: (e) => e.pan_number || e.tax_id_number || '' },
        { header: 'Marital Status', accessor: (e) => e.marital_status || 'single' },
        { header: 'Department', accessor: (e) => e.department_name },
        { header: 'Designation', accessor: (e) => e.designation_title },
        { header: 'SSF No', accessor: (e) => e.ssf_number || '' },
        { header: 'EPF No', accessor: (e) => e.epf_number || '' },
        { header: 'CIT No', accessor: (e) => e.cit_number || '' },
        { header: 'Bank Name', accessor: (e) => e.bank_name || '' },
        { header: 'Bank Account', accessor: (e) => e.bank_account_number || '' },
        { header: 'Basic Salary', accessor: (e) => Number(e.basic_salary || 0).toFixed(2) },
        {
          header: 'Total Allowances',
          accessor: (e) =>
            (
              Number(e.housing_allowance || 0) +
              Number(e.transport_allowance || 0) +
              Number(e.medical_allowance || 0) +
              Number(e.other_allowances || 0)
            ).toFixed(2),
        },
        { header: 'Status', accessor: (e) => e.employment_status },
      ],
      rows: filtered,
    });
  };

  return (
    <div className="space-y-4">
      {error && !onboardOpen && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Single-Frame Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">Staff Roster</div>
          <div className="font-mono mt-1 text-xl font-bold text-[#0F172A]">
            {employees.length}{' '}
            <span className="text-xs font-semibold text-[#047857]">({stats.activeCount} active)</span>
          </div>
        </div>
        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">SSF Enrolled (31%)</div>
          <div className="font-mono mt-1 text-xl font-bold text-[#047857]">{stats.ssfCount}</div>
        </div>
        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">EPF / CIT Enrolled</div>
          <div className="font-mono mt-1 text-xl font-bold text-[#0F172A]">
            {stats.epfOrCitCount}
          </div>
        </div>
        <div className="surface-card rounded-2xl border-[#A7F3D0] bg-[#ECFDF5]/60 px-4 py-3.5">
          <div className="text-[11px] font-medium text-[#047857]">Monthly Base Payroll</div>
          <div className="font-mono mt-1 truncate text-xl font-bold text-[#047857]">
            {formatMoney(stats.monthlyGross)}
          </div>
        </div>
      </div>

      {/* Unified Toolbar */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, PAN, department..."
            className="input-modern w-full rounded-xl py-2 pl-9 pr-3 text-sm sm:w-80"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openOnboard}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
          >
            <Plus className="h-4 w-4" />
            Add Staff Member
          </button>
        </div>
      </div>

      {/* UNIFIED MASTER DIRECTORY: 5-COLUMN FULL-WIDTH TABLE (>= 1024px) & CARDS (< 1024px) */}
      <div className="surface-card rounded-2xl">
        <div className="border-b border-[#E2E8F0] px-4 py-3">
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            Staff Directory ({filtered.length})
          </h2>
        </div>

        {/* Desktop Table (>= 1024px) — 100% width, zero horizontal scrollbar */}
        <div className="hidden lg:block">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                <th className="w-[26%] px-3 py-2.5">Employee</th>
                <th className="w-[13%] px-2 py-2.5">Status</th>
                <th className="w-[23%] px-2 py-2.5 text-right">Salary</th>
                <th className="w-[23%] px-2 py-2.5">Bank</th>
                <th className="w-[15%] px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    Loading staff directory...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    No staff members match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => {
                  const allowances =
                    Number(emp.housing_allowance || 0) +
                    Number(emp.transport_allowance || 0) +
                    Number(emp.medical_allowance || 0) +
                    Number(emp.other_allowances || 0);
                  const gross = Number(emp.basic_salary || 0) + allowances;
                  const pan = emp.pan_number || emp.tax_id_number || '—';
                  const hasStatutory =
                    Number(emp.enroll_ssf) === 1 ||
                    Number(emp.enroll_epf) === 1 ||
                    Number(emp.cit_monthly_amount || 0) > 0;
                  return (
                    <tr key={emp.id} className="align-top transition-colors hover:bg-[#ECFDF5]/40">
                      <td className="px-3 py-2.5">
                        <div className="text-[13px] font-semibold leading-snug text-[#0F172A] break-words">
                          {emp.first_name} {emp.last_name}
                        </div>
                        <div className="mt-0.5 text-xs leading-snug text-slate-600 break-words">
                          <span className="font-mono font-medium text-[#0F172A]">
                            {emp.employee_code}
                          </span>{' '}
                          · {emp.department_name}
                        </div>
                        <div className="text-xs leading-snug text-slate-500 break-words">
                          {emp.designation_title}
                        </div>
                        <div className="mt-1 font-mono text-xs text-slate-600 break-all">
                          PAN: {pan}
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <StatusBadge status={emp.employment_status} />
                          <span className="inline-block rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 capitalize">
                            {emp.marital_status || 'single'}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <div className="font-mono whitespace-nowrap text-[13px] font-bold text-[#047857]">
                          {formatMoney(gross)}
                        </div>
                        <div className="mt-0.5 font-mono whitespace-nowrap text-xs text-slate-600">
                          Base: {formatMoney(emp.basic_salary)}
                        </div>
                        <div className="font-mono whitespace-nowrap text-xs text-slate-500">
                          Allow: {formatMoney(allowances)}
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-start gap-1.5 text-xs font-medium text-[#0F172A]">
                          <Building className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="break-words">{emp.bank_name || 'Bank'}</span>
                        </div>
                        <div className="mt-0.5 pl-5 font-mono text-xs text-slate-600 break-all">
                          {maskBankAccountNumber(emp.bank_account_number)}
                        </div>
                        {hasStatutory && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {Number(emp.enroll_ssf) === 1 && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-xs font-semibold text-[#047857] whitespace-nowrap">
                                <ShieldCheck className="h-3 w-3 shrink-0 text-[#10B981]" />
                                SSF 31%
                              </span>
                            )}
                            {Number(emp.enroll_epf) === 1 && (
                              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                                EPF
                              </span>
                            )}
                            {Number(emp.cit_monthly_amount || 0) > 0 && (
                              <span className="font-mono rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                                CIT {formatMoney(emp.cit_monthly_amount)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex flex-col items-end gap-1.5 xl:flex-row xl:flex-wrap xl:justify-end">
                          <button
                            type="button"
                            onClick={() => openEditProfile(emp)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
                          >
                            <Edit3 className="h-3 w-3 shrink-0" />
                            Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => openSalaryUpdate(emp)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857] hover:bg-[#A7F3D0]/50"
                          >
                            <DollarSign className="h-3 w-3 shrink-0" />
                            Salary
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmToggle(emp)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title={
                              emp.employment_status === 'active' ? 'Deactivate' : 'Activate'
                            }
                            aria-label={
                              emp.employment_status === 'active'
                                ? `Deactivate ${emp.first_name} ${emp.last_name}`
                                : `Activate ${emp.first_name} ${emp.last_name}`
                            }
                          >
                            {emp.employment_status === 'active' ? (
                              <UserX className="h-3.5 w-3.5 text-red-600" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5 text-[#10B981]" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Tablet & Mobile Card View (< 1024px) */}
        <div className="lg:hidden">
          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              Loading staff directory...
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              No staff members match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
              {filtered.map((emp) => {
                const allowances =
                  Number(emp.housing_allowance || 0) +
                  Number(emp.transport_allowance || 0) +
                  Number(emp.medical_allowance || 0) +
                  Number(emp.other_allowances || 0);
                const gross = Number(emp.basic_salary || 0) + allowances;
                const pan = emp.pan_number || emp.tax_id_number || '—';
                const hasStatutory =
                  Number(emp.enroll_ssf) === 1 ||
                  Number(emp.enroll_epf) === 1 ||
                  Number(emp.cit_monthly_amount || 0) > 0;
                return (
                  <article
                    key={emp.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 transition-colors hover:border-[#A7F3D0]"
                  >
                    <div className="space-y-2.5">
                      {/* Header: Employee + Status */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold leading-snug text-[#0F172A] break-words">
                            {emp.first_name} {emp.last_name}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-600 break-words">
                            <span className="font-mono font-medium text-[#0F172A]">
                              {emp.employee_code}
                            </span>{' '}
                            · {emp.department_name}
                          </div>
                          <div className="text-xs text-slate-500 break-words">
                            {emp.designation_title}
                          </div>
                          <div className="mt-1 font-mono text-xs text-slate-600 break-all">
                            PAN: {pan}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <StatusBadge status={emp.employment_status} />
                          <span className="inline-block rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 capitalize">
                            {emp.marital_status || 'single'}
                          </span>
                        </div>
                      </div>

                      {/* Salary Breakdown */}
                      <div className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-500">Total Salary</span>
                          <span className="font-mono whitespace-nowrap text-sm font-bold text-[#047857]">
                            {formatMoney(gross)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 font-mono text-xs text-slate-600">
                          <span className="whitespace-nowrap">
                            Base: {formatMoney(emp.basic_salary)}
                          </span>
                          <span className="whitespace-nowrap">
                            Allow: {formatMoney(allowances)}
                          </span>
                        </div>
                      </div>

                      {/* Bank & Statutory */}
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-start gap-1.5 text-[#0F172A]">
                          <Building className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <div className="min-w-0">
                            <div className="font-medium break-words">
                              {emp.bank_name || 'Bank'}
                            </div>
                            <div className="font-mono text-slate-600 break-all">
                              {maskBankAccountNumber(emp.bank_account_number)}
                            </div>
                          </div>
                        </div>
                        {hasStatutory && (
                          <div className="flex flex-wrap items-center gap-1">
                            {Number(emp.enroll_ssf) === 1 && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-xs font-semibold text-[#047857] whitespace-nowrap">
                                <ShieldCheck className="h-3 w-3 shrink-0 text-[#10B981]" />
                                SSF 31%
                              </span>
                            )}
                            {Number(emp.enroll_epf) === 1 && (
                              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                                EPF
                              </span>
                            )}
                            {Number(emp.cit_monthly_amount || 0) > 0 && (
                              <span className="font-mono rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                                CIT {formatMoney(emp.cit_monthly_amount)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5">
                      <button
                        type="button"
                        onClick={() => openEditProfile(emp)}
                        className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
                      >
                        <Edit3 className="h-3 w-3 shrink-0" />
                        Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => openSalaryUpdate(emp)}
                        className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5 text-xs font-semibold text-[#047857] hover:bg-[#A7F3D0]/50"
                      >
                        <DollarSign className="h-3 w-3 shrink-0" />
                        Salary
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmToggle(emp)}
                        className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        title={
                          emp.employment_status === 'active' ? 'Deactivate' : 'Activate'
                        }
                        aria-label={
                          emp.employment_status === 'active'
                            ? `Deactivate ${emp.first_name} ${emp.last_name}`
                            : `Activate ${emp.first_name} ${emp.last_name}`
                        }
                      >
                        {emp.employment_status === 'active' ? (
                          <UserX className="h-3.5 w-3.5 text-red-600" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5 text-[#10B981]" />
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Onboard Employee Modal */}
      {onboardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-6 py-4 text-white">
              <h2 className="font-display text-base font-bold">Onboard Staff Profile</h2>
              <button
                type="button"
                onClick={() => setOnboardOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleOnboardSubmit} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">First Name</label>
                  <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Last Name</label>
                  <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Employee Code</label>
                  <input required value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Work Email</label>
                  <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Password (min 8)</label>
                  <div className="relative">
                    <input
                      type={showInitialPassword ? 'text' : 'password'}
                      minLength={8}
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="input-modern w-full rounded-xl py-2 pl-3 pr-9 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowInitialPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-500 hover:text-slate-900"
                    >
                      {showInitialPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hire Date</label>
                  <input type="date" required value={form.hireDate} onChange={(e) => setForm({ ...form, hireDate: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                  <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs">
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Designation</label>
                  <select value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs">
                    {designations.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Marital Status (TDS)</label>
                  <select value={form.maritalStatus} onChange={(e) => setForm({ ...form, maritalStatus: e.target.value as 'single' | 'married' })} className="input-modern w-full rounded-xl px-3 py-2 text-xs">
                    <option value="single">Single (NPR 5L Exempt Slab)</option>
                    <option value="married">Married (NPR 6L Exempt Slab)</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-[#E2E8F0] pt-3">
                <h3 className="mb-2.5 text-xs font-bold text-[#0F172A]">
                  Statutory IDs &amp; Bank Account
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">PAN Number</label>
                    <input value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value })} placeholder="e.g. 104598231" className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">SSF Number</label>
                    <input value={form.ssfNumber} onChange={(e) => setForm({ ...form, ssfNumber: e.target.value })} placeholder="SSF-..." className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">EPF / CIT Number</label>
                    <input value={form.epfNumber} onChange={(e) => setForm({ ...form, epfNumber: e.target.value })} placeholder="EPF-..." className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Bank Name</label>
                    <input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Branch</label>
                    <input value={form.bankBranch} onChange={(e) => setForm({ ...form, bankBranch: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Account Number</label>
                    <input value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-5 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium">
                    <input type="checkbox" checked={form.enrollSsf} onChange={(e) => setForm({ ...form, enrollSsf: e.target.checked })} className="accent-[#10B981]" />
                    Enroll in SSF (11% Staff + 20% Employer)
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium">
                    <input type="checkbox" checked={form.enrollEpf} onChange={(e) => setForm({ ...form, enrollEpf: e.target.checked })} className="accent-[#10B981]" />
                    Enroll in EPF (10% + 10%)
                  </label>
                  <div className="inline-flex items-center gap-2">
                    <span className="text-slate-600">Monthly CIT (NPR):</span>
                    <input type="number" min="0" value={form.citMonthlyAmount} onChange={(e) => setForm({ ...form, citMonthlyAmount: e.target.value })} className="input-modern font-mono w-24 rounded-lg px-2 py-1 text-xs" />
                  </div>
                </div>
              </div>

              <div className="border-t border-[#E2E8F0] pt-3">
                <h3 className="mb-2.5 text-xs font-bold text-[#0F172A]">Monthly Salary Structure (NPR)</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Basic Salary</label>
                    <input type="number" step="0.01" required value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Housing</label>
                    <input type="number" step="0.01" value={form.housingAllowance} onChange={(e) => setForm({ ...form, housingAllowance: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Transport</label>
                    <input type="number" step="0.01" value={form.transportAllowance} onChange={(e) => setForm({ ...form, transportAllowance: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Medical</label>
                    <input type="number" step="0.01" value={form.medicalAllowance} onChange={(e) => setForm({ ...form, medicalAllowance: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Other Allowances</label>
                    <input type="number" step="0.01" value={form.otherAllowances} onChange={(e) => setForm({ ...form, otherAllowances: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">PF %</label>
                    <input type="number" step="0.1" value={form.providentFundPercent} onChange={(e) => setForm({ ...form, providentFundPercent: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button type="button" onClick={() => setOnboardOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]">
                  Save Staff Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Profile & Statutory Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-6 py-4 text-white">
              <h2 className="font-display text-base font-bold">
                Edit Profile &amp; Statutory · {editTarget.employee_code}
              </h2>
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">First Name</label>
                  <input required value={editForm.firstName} onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Last Name</label>
                  <input required value={editForm.lastName} onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Marital Status (TDS)</label>
                  <select value={editForm.maritalStatus} onChange={(e) => setEditForm({ ...editForm, maritalStatus: e.target.value as 'single' | 'married' })} className="input-modern w-full rounded-xl px-3 py-2">
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">PAN Number</label>
                  <input value={editForm.panNumber} onChange={(e) => setEditForm({ ...editForm, panNumber: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">SSF Number</label>
                  <input value={editForm.ssfNumber} onChange={(e) => setEditForm({ ...editForm, ssfNumber: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">EPF Number</label>
                  <input value={editForm.epfNumber} onChange={(e) => setEditForm({ ...editForm, epfNumber: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">CIT Number</label>
                  <input value={editForm.citNumber} onChange={(e) => setEditForm({ ...editForm, citNumber: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Monthly CIT (NPR)</label>
                  <input type="number" min="0" value={editForm.citMonthlyAmount} onChange={(e) => setEditForm({ ...editForm, citMonthlyAmount: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Bank Name</label>
                  <input value={editForm.bankName} onChange={(e) => setEditForm({ ...editForm, bankName: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Bank Branch</label>
                  <input value={editForm.bankBranch} onChange={(e) => setEditForm({ ...editForm, bankBranch: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2" />
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block font-medium text-slate-700">Bank Account Number</label>
                  <input value={editForm.bankAccountNumber} onChange={(e) => setEditForm({ ...editForm, bankAccountNumber: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2" />
                </div>
              </div>
              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={editForm.enrollSsf} onChange={(e) => setEditForm({ ...editForm, enrollSsf: e.target.checked })} className="accent-[#10B981]" />
                  Enroll SSF (11% + 20%)
                </label>
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={editForm.enrollEpf} onChange={(e) => setEditForm({ ...editForm, enrollEpf: e.target.checked })} className="accent-[#10B981]" />
                  Enroll EPF (10% + 10%)
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button type="button" onClick={() => setEditTarget(null)} className="rounded-xl border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#10B981] px-4 py-2 font-semibold text-white hover:bg-[#059669]">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Salary Structure Modal */}
      {salaryTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <div>
                <h2 className="font-display text-base font-bold">Update Salary Structure</h2>
                <p className="text-xs text-[#A7F3D0]">
                  {salaryTarget.first_name} {salaryTarget.last_name} ({salaryTarget.employee_code})
                </p>
              </div>
              <button type="button" onClick={() => setSalaryTarget(null)} className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSalarySubmit} className="space-y-4 px-5 py-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Basic Salary (NPR)</label>
                  <input type="number" step="0.01" required value={salaryForm.basicSalary} onChange={(e) => setSalaryForm({ ...salaryForm, basicSalary: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Housing Allowance</label>
                  <input type="number" step="0.01" value={salaryForm.housingAllowance} onChange={(e) => setSalaryForm({ ...salaryForm, housingAllowance: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Transport Allowance</label>
                  <input type="number" step="0.01" value={salaryForm.transportAllowance} onChange={(e) => setSalaryForm({ ...salaryForm, transportAllowance: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Medical Allowance</label>
                  <input type="number" step="0.01" value={salaryForm.medicalAllowance} onChange={(e) => setSalaryForm({ ...salaryForm, medicalAllowance: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Other Allowances</label>
                  <input type="number" step="0.01" value={salaryForm.otherAllowances} onChange={(e) => setSalaryForm({ ...salaryForm, otherAllowances: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">PF %</label>
                  <input type="number" step="0.1" value={salaryForm.providentFundPercent} onChange={(e) => setSalaryForm({ ...salaryForm, providentFundPercent: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Effective From</label>
                  <input type="date" required value={salaryForm.effectiveFrom} onChange={(e) => setSalaryForm({ ...salaryForm, effectiveFrom: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Revision Remarks (optional)</label>
                  <input type="text" value={salaryForm.remarks} onChange={(e) => setSalaryForm({ ...salaryForm, remarks: e.target.value })} placeholder="e.g. Annual increment" className="input-modern w-full rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button type="button" onClick={() => setSalaryTarget(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]">
                  Save Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Deactivate/Activate Dialog */}
      {confirmToggle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              {confirmToggle.employment_status === 'active'
                ? 'Deactivate Staff Member?'
                : 'Reactivate Staff Member?'}
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              {confirmToggle.employment_status === 'active'
                ? `${confirmToggle.first_name} ${confirmToggle.last_name} will be excluded from future payroll runs.`
                : `${confirmToggle.first_name} ${confirmToggle.last_name} will regain active payroll status.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmToggle(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmToggle}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                  confirmToggle.employment_status === 'active'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#10B981] hover:bg-[#059669]'
                }`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
