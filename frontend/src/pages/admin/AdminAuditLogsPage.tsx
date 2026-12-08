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
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">Security & Payroll Audit Trail</h2>
        <p className="text-xs text-slate-500">
          Immutable log of logins, salary revisions, leave decisions, and payroll finalizations.
        </p>
      </div>
      {error && (
        <div className="m-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="px-5 py-2.5">Timestamp</th>
              <th className="px-4 py-2.5">Actor</th>
              <th className="px-4 py-2.5">Action</th>
              <th className="px-4 py-2.5">Entity</th>
              <th className="px-5 py-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="font-mono px-5 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                  {log.created_at}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-800">{log.actor_email || 'system'}</td>
                <td className="font-mono px-4 py-2.5 text-xs font-medium text-slate-900">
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
