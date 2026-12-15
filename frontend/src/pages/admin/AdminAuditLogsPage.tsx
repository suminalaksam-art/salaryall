import React, { useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../../services/api';
import { AuditLog } from '../../types/api';

export const AdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<{ logs: AuditLog[] }>('/audit-logs')
      .then((res) => setLogs(res.data.logs))
      .catch((err) => setError(extractErrorMessage(err)));
  }, []);

  return (
    <div className="surface-card overflow-hidden rounded-2xl">
      <div className="border-b border-[#E2E8F0] px-5 py-4">
        <h2 className="font-display text-sm font-semibold text-[#0F172A]">
          Security &amp; Payroll Audit Reports
        </h2>
        <p className="text-xs text-slate-500">
          Immutable log of logins, salary revisions, leave decisions, and payroll finalizations.
        </p>
      </div>
      {error && (
        <div className="m-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-slate-600">
              <th className="px-5 py-2.5">Timestamp</th>
              <th className="px-4 py-2.5">Actor</th>
              <th className="px-4 py-2.5">Action</th>
              <th className="px-4 py-2.5">Entity</th>
              <th className="px-5 py-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-6 text-center text-xs text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="transition-colors hover:bg-[#ECFDF5]/40">
                  <td className="font-mono whitespace-nowrap px-5 py-2.5 text-xs text-slate-500">
                    {log.created_at}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-800">
                    {log.actor_email || 'system'}
                  </td>
                  <td className="font-mono px-4 py-2.5 text-xs font-semibold text-[#047857]">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {log.entity_name}
                    {log.entity_id ? ` #${log.entity_id}` : ''}
                  </td>
                  <td className="font-mono px-5 py-2.5 text-xs text-slate-500">
                    {log.details ? JSON.stringify(log.details) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
