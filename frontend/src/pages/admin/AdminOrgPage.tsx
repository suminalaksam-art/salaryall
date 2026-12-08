import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { Department, Designation, TaxSlab } from '../../types/api';

export const AdminOrgPage: React.FC = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [taxSlabs, setTaxSlabs] = useState<TaxSlab[]>([]);
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [desigTitle, setDesigTitle] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [dRes, gRes, tRes] = await Promise.all([
        api.get<{ departments: Department[] }>('/departments'),
        api.get<{ designations: Designation[] }>('/designations'),
        api.get<{ taxSlabs: TaxSlab[] }>('/tax-slabs'),
      ]);
      setDepartments(dRes.data.departments);
      setDesignations(gRes.data.designations);
      setTaxSlabs(tRes.data.taxSlabs);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/departments', { name: deptName, description: deptDesc });
      setDeptName('');
      setDeptDesc('');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to add department'));
    }
  };

  const handleDeleteDept = async (id: number) => {
    setError('');
    try {
      await api.delete(`/departments/${id}`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete department'));
    }
  };

  const handleAddDesignation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/designations', { title: desigTitle, levelOrder: designations.length + 1 });
      setDesigTitle('');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to add designation'));
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Departments */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Departments</h2>
          <form onSubmit={handleAddDept} className="mt-3 flex flex-wrap gap-2">
            <input
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Department name"
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              placeholder="Description (optional)"
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md bg-teal-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-200">
            {departments.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-medium text-slate-900">
                    {d.name}{' '}
                    <span className="font-mono text-xs text-slate-400">
                      ({d.employee_count ?? 0})
                    </span>
                  </div>
                  {d.description && <div className="text-xs text-slate-500">{d.description}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDept(d.id)}
                  className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  title="Delete unused department"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Designations */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Job Designations</h2>
          <form onSubmit={handleAddDesignation} className="mt-3 flex gap-2">
            <input
              required
              value={desigTitle}
              onChange={(e) => setDesigTitle(e.target.value)}
              placeholder="e.g. Senior Payroll Analyst"
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md bg-teal-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
          <div className="mt-4 divide-y divide-slate-200">
            {designations.map((g) => (
              <div key={g.id} className="flex items-center justify-between py-2 text-sm">
                <span className="font-medium text-slate-900">{g.title}</span>
                <span className="font-mono text-xs text-slate-500">Level {g.level_order}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tax Slabs */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Progressive Annual Tax Slabs</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Applied automatically by payrollService during monthly draft payroll generation.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5">Bracket</th>
                <th className="px-4 py-2.5 text-right">Min Annual Income</th>
                <th className="px-4 py-2.5 text-right">Max Annual Income</th>
                <th className="px-4 py-2.5 text-right">Tax Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {taxSlabs.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{s.slab_name}</td>
                  <td className="font-mono px-4 py-2.5 text-right text-xs">
                    {formatMoney(s.min_annual_income)}
                  </td>
                  <td className="font-mono px-4 py-2.5 text-right text-xs">
                    {s.max_annual_income === null ? 'No Upper Limit' : formatMoney(s.max_annual_income)}
                  </td>
                  <td className="font-mono px-4 py-2.5 text-right text-xs font-semibold text-teal-800">
                    {Number(s.tax_rate_percent)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
