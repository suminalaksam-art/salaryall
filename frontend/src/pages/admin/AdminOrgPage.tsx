import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Landmark, Plus, Save, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { Department, Designation, PayrollSettings, TaxSlab } from '../../types/api';
import { BS_MONTHS } from '../../utils/nepaliCalendar';

export const AdminOrgPage: React.FC = () => {
  const { setLanguage, setDateFormat } = useLanguage();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [taxSlabs, setTaxSlabs] = useState<TaxSlab[]>([]);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);

  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [desigTitle, setDesigTitle] = useState('');

  const [newSlab, setNewSlab] = useState({
    slabName: '',
    maritalStatus: 'single' as 'single' | 'married',
    minAnnualIncome: '0',
    maxAnnualIncome: '',
    taxRatePercent: '10',
    fiscalYear: '2083/84',
    effectiveFrom: '2026-07-17',
    effectiveTo: '',
  });

  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'department' | 'taxSlab';
    id: number;
    label: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [dRes, gRes, tRes, sRes] = await Promise.all([
        api.get<{ departments: Department[] }>('/departments'),
        api.get<{ designations: Designation[] }>('/designations'),
        api.get<{ taxSlabs: TaxSlab[] }>('/tax-slabs'),
        api.get<{ settings: PayrollSettings }>('/settings'),
      ]);
      setDepartments(dRes.data.departments);
      setDesignations(gRes.data.designations);
      setTaxSlabs(tRes.data.taxSlabs);
      setSettings(sRes.data.settings);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setError('');
    setNotice('');
    setSavingSettings(true);
    try {
      const res = await api.put<{ settings: PayrollSettings }>('/settings', settings);
      setSettings(res.data.settings);
      if (res.data.settings.language === 'ne' || res.data.settings.language === 'en') {
        setLanguage(res.data.settings.language);
      }
      if (
        res.data.settings.date_format === 'BS' ||
        res.data.settings.date_format === 'AD' ||
        res.data.settings.date_format === 'BOTH'
      ) {
        setDateFormat(res.data.settings.date_format);
      }
      setNotice('All payroll, calendar, language, bonus, and statutory settings saved.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save settings'));
    } finally {
      setSavingSettings(false);
    }
  };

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

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setError('');
    try {
      if (confirmDelete.kind === 'department') {
        await api.delete(`/departments/${confirmDelete.id}`);
        setNotice(`Department "${confirmDelete.label}" deleted.`);
      } else {
        await api.delete(`/tax-slabs/${confirmDelete.id}`);
        setNotice(`Tax slab "${confirmDelete.label}" deleted.`);
      }
      setConfirmDelete(null);
      await loadAll();
    } catch (err) {
      setConfirmDelete(null);
      setError(
        extractErrorMessage(
          err,
          confirmDelete.kind === 'department'
            ? 'Unable to delete department'
            : 'Unable to delete tax slab'
        )
      );
    }
  };

  const handleAddDesignation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/designations', { title: desigTitle, levelOrder: designations.length + 1 });
      setDesigTitle('');
      setNotice('Job designation added.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to add designation'));
    }
  };

  const handleAddTaxSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/tax-slabs', {
        slabName: newSlab.slabName,
        maritalStatus: newSlab.maritalStatus,
        minAnnualIncome: Number(newSlab.minAnnualIncome),
        maxAnnualIncome: newSlab.maxAnnualIncome ? Number(newSlab.maxAnnualIncome) : null,
        taxRatePercent: Number(newSlab.taxRatePercent),
        fiscalYear: newSlab.fiscalYear || '2083/84',
        effectiveFrom: newSlab.effectiveFrom || '2026-07-17',
        effectiveTo: newSlab.effectiveTo || null,
        isActive: true,
      });
      setNewSlab({
        slabName: '',
        maritalStatus: 'single',
        minAnnualIncome: '0',
        maxAnnualIncome: '',
        taxRatePercent: '10',
        fiscalYear: settings?.fiscal_year || '2083/84',
        effectiveFrom: '2026-07-17',
        effectiveTo: '',
      });
      setNotice('New IRD tax slab added.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to add tax slab'));
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* UNIFIED SETTINGS FORM: FISCAL YEAR + BS CALENDAR + ALLOWANCES/DASHAIN + SSF/CIT/EPF/BANK */}
      {settings && (
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Fiscal Year & BS Calendar Settings */}
            <div className="surface-card overflow-hidden rounded-2xl lg:col-span-6">
              <div className="flex items-center gap-2 bg-[#0F172A] px-5 py-3 text-white">
                <Calendar className="h-4 w-4 text-[#34D399]" />
                <h2 className="font-display text-xs font-bold tracking-wide uppercase">
                  Fiscal Year &amp; BS Calendar Settings
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-3 p-4 text-xs sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-medium text-slate-600">Organization Name</label>
                  <input
                    value={settings.company_name}
                    onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                    className="input-modern w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Company PAN</label>
                  <input
                    value={settings.company_pan}
                    onChange={(e) => setSettings({ ...settings, company_pan: e.target.value })}
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">SSF Employer Code</label>
                  <input
                    value={settings.company_ssf_code}
                    onChange={(e) =>
                      setSettings({ ...settings, company_ssf_code: e.target.value })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Nepal Fiscal Year</label>
                  <input
                    value={settings.fiscal_year}
                    onChange={(e) => setSettings({ ...settings, fiscal_year: e.target.value })}
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Calendar Mode</label>
                  <select
                    value={settings.calendar_mode}
                    onChange={(e) =>
                      setSettings({ ...settings, calendar_mode: e.target.value as 'BS' | 'AD' })
                    }
                    className="input-modern w-full rounded-xl px-3 py-1.5"
                  >
                    <option value="BS">Nepali BS (Bikram Sambat)</option>
                    <option value="AD">Gregorian AD</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Current BS Year</label>
                  <input
                    type="number"
                    value={settings.current_bs_year}
                    onChange={(e) =>
                      setSettings({ ...settings, current_bs_year: Number(e.target.value) })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Current BS Month</label>
                  <select
                    value={settings.current_bs_month}
                    onChange={(e) =>
                      setSettings({ ...settings, current_bs_month: Number(e.target.value) })
                    }
                    className="input-modern w-full rounded-xl px-2.5 py-1.5"
                  >
                    {BS_MONTHS.map((m) => (
                      <option key={m.bsMonth} value={m.bsMonth}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Working Days / Mo</label>
                  <input
                    type="number"
                    min={20}
                    max={31}
                    value={settings.working_days_per_month}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        working_days_per_month: Number(e.target.value),
                      })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">OT Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    value={settings.overtime_multiplier}
                    onChange={(e) =>
                      setSettings({ ...settings, overtime_multiplier: Number(e.target.value) })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Display Language</label>
                  <select
                    value={settings.language || 'en'}
                    onChange={(e) =>
                      setSettings({ ...settings, language: e.target.value as 'en' | 'ne' })
                    }
                    className="input-modern w-full rounded-xl px-3 py-1.5"
                  >
                    <option value="en">English</option>
                    <option value="ne">नेपाली (Nepali)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Date Display</label>
                  <select
                    value={settings.date_format || 'BOTH'}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        date_format: e.target.value as 'BS' | 'AD' | 'BOTH',
                      })
                    }
                    className="input-modern w-full rounded-xl px-3 py-1.5"
                  >
                    <option value="BOTH">BS + AD (Both)</option>
                    <option value="BS">Bikram Sambat (BS)</option>
                    <option value="AD">Gregorian (AD)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Allowances, Dashain Bonus & SSF/EPF/CIT Rates */}
            <div className="surface-card overflow-hidden rounded-2xl lg:col-span-6">
              <div className="flex items-center justify-between bg-[#0F172A] px-5 py-3 text-white">
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-[#34D399]" />
                  <h2 className="font-display text-xs font-bold tracking-wide uppercase">
                    Dashain Bonus, Allowances &amp; SSF / EPF / CIT Rates
                  </h2>
                </div>
                <SlidersHorizontal className="h-4 w-4 text-[#34D399]" />
              </div>
              <div className="grid grid-cols-2 gap-3 p-4 text-xs sm:grid-cols-3">
                <div className="col-span-2 sm:col-span-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 font-semibold text-[#047857]">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.dashain_bonus_enabled)}
                      onChange={(e) =>
                        setSettings({ ...settings, dashain_bonus_enabled: e.target.checked ? 1 : 0 })
                      }
                      className="accent-[#10B981]"
                    />
                    Statutory Dashain Bonus (1 Month Basic Salary)
                  </label>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Bonus BS Month</label>
                  <select
                    value={settings.dashain_bonus_month_bs}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        dashain_bonus_month_bs: Number(e.target.value),
                      })
                    }
                    className="input-modern w-full rounded-xl px-2.5 py-1.5"
                  >
                    {BS_MONTHS.map((m) => (
                      <option key={m.bsMonth} value={m.bsMonth}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Bonus Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    value={settings.dashain_bonus_multiplier}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        dashain_bonus_multiplier: Number(e.target.value),
                      })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Bank Format</label>
                  <select
                    value={settings.default_bank_format}
                    onChange={(e) =>
                      setSettings({ ...settings, default_bank_format: e.target.value })
                    }
                    className="input-modern w-full rounded-xl px-2.5 py-1.5"
                  >
                    <option value="Nepal SBI">Nepal SBI Bank</option>
                    <option value="Nabil Bank">Nabil Bank</option>
                    <option value="NIC Asia">NIC Asia Bank</option>
                    <option value="Global IME">Global IME Bank</option>
                    <option value="Standard Chartered">Standard Chartered</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Housing (NPR)</label>
                  <input
                    type="number"
                    value={settings.default_allowance_housing}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        default_allowance_housing: Number(e.target.value),
                      })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Transport (NPR)</label>
                  <input
                    type="number"
                    value={settings.default_allowance_transport}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        default_allowance_transport: Number(e.target.value),
                      })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Medical (NPR)</label>
                  <input
                    type="number"
                    value={settings.default_allowance_medical}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        default_allowance_medical: Number(e.target.value),
                      })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">SSF Staff / Emp (%)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      value={settings.ssf_employee_percent}
                      onChange={(e) =>
                        setSettings({ ...settings, ssf_employee_percent: Number(e.target.value) })
                      }
                      className="input-modern font-mono w-full rounded-xl px-2 py-1.5"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={settings.ssf_employer_percent}
                      onChange={(e) =>
                        setSettings({ ...settings, ssf_employer_percent: Number(e.target.value) })
                      }
                      className="input-modern font-mono w-full rounded-xl px-2 py-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">EPF Staff / Emp (%)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      value={settings.epf_employee_percent}
                      onChange={(e) =>
                        setSettings({ ...settings, epf_employee_percent: Number(e.target.value) })
                      }
                      className="input-modern font-mono w-full rounded-xl px-2 py-1.5"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={settings.epf_employer_percent}
                      onChange={(e) =>
                        setSettings({ ...settings, epf_employer_percent: Number(e.target.value) })
                      }
                      className="input-modern font-mono w-full rounded-xl px-2 py-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">CIT Annual Cap</label>
                  <input
                    type="number"
                    value={settings.cit_max_annual_limit}
                    onChange={(e) =>
                      setSettings({ ...settings, cit_max_annual_limit: Number(e.target.value) })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-1.5"
                  />
                </div>
              </div>
              <div className="flex justify-end border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingSettings ? 'Saving...' : 'Save All Payroll Settings'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* UNIFIED TAX SLABS (SINGLE VS MARRIED) */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            IRD Tax Slabs (Single &amp; Married)
          </h2>
        </div>

        <form
          onSubmit={handleAddTaxSlab}
          className="grid grid-cols-1 gap-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-7"
        >
          <input
            required
            value={newSlab.slabName}
            onChange={(e) => setNewSlab({ ...newSlab, slabName: e.target.value })}
            placeholder="Slab Name"
            className="input-modern rounded-xl px-3 py-1.5 sm:col-span-2"
          />
          <input
            required
            value={newSlab.fiscalYear}
            onChange={(e) => setNewSlab({ ...newSlab, fiscalYear: e.target.value })}
            placeholder="FY e.g. 2083/84"
            aria-label="Fiscal Year"
            className="input-modern font-mono rounded-xl px-3 py-1.5"
          />
          <select
            value={newSlab.maritalStatus}
            onChange={(e) =>
              setNewSlab({
                ...newSlab,
                maritalStatus: e.target.value as 'single' | 'married',
              })
            }
            className="input-modern rounded-xl px-3 py-1.5"
          >
            <option value="single">Single</option>
            <option value="married">Married</option>
          </select>
          <input
            type="number"
            required
            value={newSlab.minAnnualIncome}
            onChange={(e) => setNewSlab({ ...newSlab, minAnnualIncome: e.target.value })}
            placeholder="Min Annual NPR"
            className="input-modern font-mono rounded-xl px-3 py-1.5"
          />
          <input
            type="number"
            value={newSlab.maxAnnualIncome}
            onChange={(e) => setNewSlab({ ...newSlab, maxAnnualIncome: e.target.value })}
            placeholder="Max (empty=∞)"
            className="input-modern font-mono rounded-xl px-3 py-1.5"
          />
          <div className="flex gap-2">
            <input
              type="number"
              step="0.5"
              required
              value={newSlab.taxRatePercent}
              onChange={(e) => setNewSlab({ ...newSlab, taxRatePercent: e.target.value })}
              placeholder="Rate %"
              className="input-modern font-mono w-20 rounded-xl px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#10B981] px-3 py-1.5 font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {(['single', 'married'] as const).map((group) => {
            const rows = taxSlabs.filter((s) => (s.marital_status || 'single') === group);
            return (
              <div key={group}>
                <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#0F172A] capitalize">
                  {group} Thresholds
                </div>
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-slate-500">
                      <th className="px-4 py-2">Bracket</th>
                      <th className="px-3 py-2 text-right">Range (NPR)</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-4 py-2 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {rows.map((s) => (
                      <tr key={s.id} className="hover:bg-[#ECFDF5]/40">
                        <td className="px-4 py-2">
                          <div className="font-medium text-[#0F172A]">{s.slab_name}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            FY {s.fiscal_year || '2083/84'} · From {s.effective_from || '2026-07-17'}
                            {s.effective_to ? ` to ${s.effective_to}` : ''}
                          </div>
                        </td>
                        <td className="font-mono px-3 py-2 text-right text-slate-600">
                          {formatMoney(s.min_annual_income)} –{' '}
                          {s.max_annual_income === null ? '∞' : formatMoney(s.max_annual_income)}
                        </td>
                        <td className="font-mono px-3 py-2 text-right font-bold text-[#047857]">
                          {Number(s.tax_rate_percent)}%
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'taxSlab',
                                id: s.id,
                                label: s.slab_name,
                              })
                            }
                            className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete tax slab ${s.slab_name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </div>

      {/* UNIFIED DEPARTMENTS & DESIGNATIONS */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-bold text-[#0F172A]">Departments</h2>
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
              placeholder="Description"
              className="input-modern flex-1 rounded-xl px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
          <div className="mt-4 divide-y divide-[#E2E8F0]">
            {departments.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-[#0F172A]">
                    {d.name}{' '}
                    <span className="font-mono text-slate-400">({d.employee_count ?? 0})</span>
                  </div>
                  {d.description && <div className="text-slate-500">{d.description}</div>}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDelete({
                      kind: 'department',
                      id: d.id,
                      label: d.name,
                    })
                  }
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  aria-label={`Delete department ${d.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-bold text-[#0F172A]">Job Designations</h2>
          <form onSubmit={handleAddDesignation} className="mt-3 flex gap-2">
            <input
              required
              value={desigTitle}
              onChange={(e) => setDesigTitle(e.target.value)}
              placeholder="e.g. Senior Payroll Officer"
              className="input-modern flex-1 rounded-xl px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
          <div className="mt-4 divide-y divide-[#E2E8F0]">
            {designations.map((g) => (
              <div key={g.id} className="flex items-center justify-between py-2 text-xs">
                <span className="font-semibold text-[#0F172A]">{g.title}</span>
                <span className="font-mono text-slate-500">Level {g.level_order}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              {confirmDelete.kind === 'department' ? 'Delete Department?' : 'Delete IRD Tax Slab?'}
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Remove &ldquo;{confirmDelete.label}&rdquo;? This change applies immediately to future
              configurations.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
