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
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Departments */}
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-zinc-950">Departments</h2>
          <form onSubmit={handleAddDept} className="mt-3 flex flex-wrap gap-2">
            <input
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Department name"
              className="input-modern flex-1 rounded-xl px-3 py-1.5 text-xs"
            />
            <input
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              placeholder="Description (optional)"
              className="input-modern flex-1 rounded-xl px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#FE6733]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="mt-4 divide-y divide-[#ECE8E1]">
            {departments.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-medium text-zinc-950">
                    {d.name}{' '}
                    <span className="font-mono text-xs text-zinc-400">
                      ({d.employee_count ?? 0})
                    </span>
                  </div>
                  {d.description && <div className="text-xs text-zinc-500">{d.description}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDept(d.id)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-700"
                  title="Delete unused department"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Designations */}
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-zinc-950">Job Designations</h2>
          <form onSubmit={handleAddDesignation} className="mt-3 flex gap-2">
            <input
              required
              value={desigTitle}
              onChange={(e) => setDesigTitle(e.target.value)}
              placeholder="e.g. Senior Payroll Analyst"
              className="input-modern flex-1 rounded-xl px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#FE6733]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
          <div className="mt-4 divide-y divide-[#ECE8E1]">
            {designations.map((g) => (
              <div key={g.id} className="flex items-center justify-between py-2 text-sm">
                <span className="font-medium text-zinc-950">{g.title}</span>
                <span className="font-mono text-xs text-zinc-500">Level {g.level_order}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tax Slabs */}
      <div className="surface-card overflow-hidden rounded-2xl p-5">
        <h2 className="font-display text-sm font-semibold text-zinc-950">
          Progressive Annual Tax Slabs
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          Applied automatically during monthly draft payroll generation.
        </p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E2DC]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                <th className="px-4 py-2.5">Bracket</th>
                <th className="px-4 py-2.5 text-right">Min Annual Income</th>
                <th className="px-4 py-2.5 text-right">Max Annual Income</th>
                <th className="px-4 py-2.5 text-right">Tax Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E1]">
              {taxSlabs.map((s) => (
                <tr key={s.id} className="transition-colors hover:bg-[#FFF8F2]/60">
                  <td className="px-4 py-2.5 font-medium text-zinc-950">{s.slab_name}</td>
                  <td className="font-mono px-4 py-2.5 text-right text-xs text-zinc-700">
                    {formatMoney(s.min_annual_income)}
                  </td>
                  <td className="font-mono px-4 py-2.5 text-right text-xs text-zinc-700">
                    {s.max_annual_income === null ? 'No Upper Limit' : formatMoney(s.max_annual_income)}
                  </td>
                  <td className="font-mono px-4 py-2.5 text-right text-xs font-semibold text-[#C94518]">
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
