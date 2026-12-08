import React, { useCallback, useEffect, useState } from 'react';
import { DollarSign, Download, Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import { Department, Designation, EmployeeRecord } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';

export const AdminEmployeesPage: React.FC = () => {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [onboardOpen, setOnboardOpen] = useState(false);
  const [salaryTarget, setSalaryTarget] = useState<EmployeeRecord | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<EmployeeRecord | null>(null);

  // Onboard form state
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
    bankName: '',
    bankAccountNumber: '',
    basicSalary: '4500',
    housingAllowance: '800',
    transportAllowance: '250',
    medicalAllowance: '200',
    otherAllowances: '0',
    providentFundPercent: '5',
  });

  // Salary structure update form state
  const [salaryForm, setSalaryForm] = useState({
    basicSalary: '0',
    housingAllowance: '0',
    transportAllowance: '0',
    medicalAllowance: '0',
    otherAllowances: '0',
    providentFundPercent: '5',
    effectiveFrom: new Date().toISOString().slice(0, 10),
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
        basicSalary: Number(form.basicSalary),
        housingAllowance: Number(form.housingAllowance),
        transportAllowance: Number(form.transportAllowance),
        medicalAllowance: Number(form.medicalAllowance),
        otherAllowances: Number(form.otherAllowances),
        providentFundPercent: Number(form.providentFundPercent),
      });
      setOnboardOpen(false);
      setNotice('Employee onboarded with user login, salary structure, and annual leave balances.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Onboarding failed'));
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
      });
      setSalaryTarget(null);
      setNotice(`Updated salary structure for ${salaryTarget.first_name} ${salaryTarget.last_name}.`);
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
      emp.department_name.toLowerCase().includes(q)
    );
  });

  const handleDownloadCsv = () => {
    ExportTable.toCsv({
      filename: `salaryall-employees-${new Date().toISOString().slice(0, 10)}.csv`,
      columns: [
        { header: 'Employee Code', accessor: (e) => e.employee_code },
        { header: 'Full Name', accessor: (e) => `${e.first_name} ${e.last_name}` },
        { header: 'Email', accessor: (e) => e.email },
        { header: 'Department', accessor: (e) => e.department_name },
        { header: 'Designation', accessor: (e) => e.designation_title },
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
        {
          header: 'Provident Fund (%)',
          accessor: (e) => Number(e.provident_fund_percent || 0).toFixed(2),
        },
        { header: 'Status', accessor: (e) => e.employment_status },
      ],
      rows: filtered,
    });
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee code, name, email..."
            className="w-72 rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-700 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={openOnboard}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-teal-800 px-4 py-2 text-xs font-medium text-white hover:bg-teal-900"
          >
            <Plus className="h-4 w-4" />
            Onboard Employee
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Department & Title</th>
                <th className="px-4 py-3 text-right">Basic Salary</th>
                <th className="px-4 py-3 text-right">Total Allowances</th>
                <th className="px-4 py-3 text-right">PF %</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">
                    Loading employees...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">
                    No employees found matching your search.
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => {
                  const allowances =
                    Number(emp.housing_allowance || 0) +
                    Number(emp.transport_allowance || 0) +
                    Number(emp.medical_allowance || 0) +
                    Number(emp.other_allowances || 0);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/75">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {emp.first_name} {emp.last_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          <span className="font-mono">{emp.employee_code}</span> · {emp.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{emp.designation_title}</div>
                        <div className="text-xs text-slate-500">{emp.department_name}</div>
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs font-medium text-slate-900">
                        {formatMoney(emp.basic_salary)}
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs text-slate-700">
                        {formatMoney(allowances)}
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs text-slate-600">
                        {Number(emp.provident_fund_percent)}%
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={emp.employment_status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openSalaryUpdate(emp)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <DollarSign className="h-3 w-3" />
                            Adjust Salary
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmToggle(emp)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {emp.employment_status === 'active' ? (
                              <>
                                <UserX className="h-3 w-3 text-red-600" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3 w-3 text-emerald-700" />
                                Activate
                              </>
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
      </div>

      {/* Onboard Employee Modal */}
      {onboardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Onboard Employee (Transactional)
              </h2>
              <button type="button" onClick={() => setOnboardOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleOnboardSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">First Name</label>
                  <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Last Name</label>
                  <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Work Email</label>
                  <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Initial Password (min 8 chars)</label>
                  <input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Employee Code</label>
                  <input required value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hire Date</label>
                  <input type="date" required value={form.hireDate} onChange={(e) => setForm({ ...form, hireDate: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                  <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Designation</label>
                  <select value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    {designations.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h3 className="mb-3 text-xs font-semibold text-slate-700">Initial Salary Structure</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Basic Salary</label>
                    <input type="number" step="0.01" required value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Housing</label>
                    <input type="number" step="0.01" value={form.housingAllowance} onChange={(e) => setForm({ ...form, housingAllowance: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Transport</label>
                    <input type="number" step="0.01" value={form.transportAllowance} onChange={(e) => setForm({ ...form, transportAllowance: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Medical</label>
                    <input type="number" step="0.01" value={form.medicalAllowance} onChange={(e) => setForm({ ...form, medicalAllowance: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Other Allowances</label>
                    <input type="number" step="0.01" value={form.otherAllowances} onChange={(e) => setForm({ ...form, otherAllowances: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Provident Fund (%)</label>
                    <input type="number" step="0.1" value={form.providentFundPercent} onChange={(e) => setForm({ ...form, providentFundPercent: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" onClick={() => setOnboardOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-teal-800 px-4 py-2 text-xs font-medium text-white hover:bg-teal-900">
                  Create Employee & Salary Structure
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Salary Structure Modal */}
      {salaryTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Update Salary Structure
                </h2>
                <p className="text-xs text-slate-500">
                  {salaryTarget.first_name} {salaryTarget.last_name} ({salaryTarget.employee_code})
                </p>
              </div>
              <button type="button" onClick={() => setSalaryTarget(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSalarySubmit} className="space-y-4 px-5 py-5">
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Basic Salary</label>
                  <input type="number" step="0.01" required value={salaryForm.basicSalary} onChange={(e) => setSalaryForm({ ...salaryForm, basicSalary: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Housing Allowance</label>
                  <input type="number" step="0.01" value={salaryForm.housingAllowance} onChange={(e) => setSalaryForm({ ...salaryForm, housingAllowance: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Transport Allowance</label>
                  <input type="number" step="0.01" value={salaryForm.transportAllowance} onChange={(e) => setSalaryForm({ ...salaryForm, transportAllowance: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Medical Allowance</label>
                  <input type="number" step="0.01" value={salaryForm.medicalAllowance} onChange={(e) => setSalaryForm({ ...salaryForm, medicalAllowance: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Other Allowances</label>
                  <input type="number" step="0.01" value={salaryForm.otherAllowances} onChange={(e) => setSalaryForm({ ...salaryForm, otherAllowances: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Provident Fund (%)</label>
                  <input type="number" step="0.1" value={salaryForm.providentFundPercent} onChange={(e) => setSalaryForm({ ...salaryForm, providentFundPercent: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Effective From</label>
                <input type="date" required value={salaryForm.effectiveFrom} onChange={(e) => setSalaryForm({ ...salaryForm, effectiveFrom: e.target.value })} className="font-mono w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" onClick={() => setSalaryTarget(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-teal-800 px-4 py-2 text-xs font-medium text-white hover:bg-teal-900">
                  Save New Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Deactivate/Activate Dialog */}
      {confirmToggle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">
              {confirmToggle.employment_status === 'active' ? 'Deactivate Employee?' : 'Reactivate Employee?'}
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              {confirmToggle.employment_status === 'active'
                ? `${confirmToggle.first_name} ${confirmToggle.last_name} will be excluded from future payroll runs and login access.`
                : `${confirmToggle.first_name} ${confirmToggle.last_name} will regain active payroll and login status.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmToggle(null)} className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmToggle}
                className={`rounded-md px-3.5 py-2 text-xs font-medium text-white ${
                  confirmToggle.employment_status === 'active'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-teal-800 hover:bg-teal-900'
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
