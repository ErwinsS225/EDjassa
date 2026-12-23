import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import {
  ROLE_LABELS,
  formatDateTime,
  type AuditLog,
  type RoleCode,
} from '../../../shared/types.ts';

const ENTITY_TYPES: AuditLog['entityType'][] = [
  'SUPPLIER',
  'PRODUCT',
  'OFFER',
  'INVENTORY',
  'ORDER',
  'SUB_ORDER',
  'PAYMENT',
  'SETTLEMENT',
  'EXPENSE',
  'SETTINGS',
  'CATEGORY',
  'USER',
];

function escapeCsvCell(value: string | null | undefined): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(';') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function AuditLogPanel({ auditLogs }: { auditLogs: AuditLog[] }) {
  const [query, setQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<'ALL' | AuditLog['entityType']>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | RoleCode>('ALL');
  const [visibleCount, setVisibleCount] = useState(50);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (entityFilter !== 'ALL' && log.entityType !== entityFilter) return false;
      if (roleFilter !== 'ALL' && log.role !== roleFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        log.entityId.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, query, entityFilter, roleFilter]);

  const displayed = filtered.slice(0, visibleCount);

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Action',
      'Entité',
      'ID Entité',
      'Détail',
      'Acteur',
      'Rôle',
      'Avant',
      'Après',
    ].join(';');
    const rows = filtered.map((log) =>
      [
        escapeCsvCell(log.createdAt),
        escapeCsvCell(log.action),
        escapeCsvCell(log.entityType),
        escapeCsvCell(log.entityId),
        escapeCsvCell(log.summary),
        escapeCsvCell(log.actor),
        escapeCsvCell(log.role),
        escapeCsvCell(log.beforeValue),
        escapeCsvCell(log.afterValue),
      ].join(';')
    );
    const csv = `\uFEFF${header}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'babisource-audit-logs.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Journal d’audit immuable ({filtered.length}
            {filtered.length !== auditLogs.length ? ` / ${auditLogs.length}` : ''})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Traçabilité complète des actions critiques : commandes, prix, stocks, règlements, paramètres et utilisateurs.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 shrink-0 self-start lg:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Exporter CSV
        </button>
      </div>

      {/* Filtres */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(50);
            }}
            placeholder="Rechercher action, acteur, détail..."
            className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
        <select
          value={entityFilter}
          onChange={(e) => {
            setEntityFilter(e.target.value as 'ALL' | AuditLog['entityType']);
            setVisibleCount(50);
          }}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          <option value="ALL">Toutes les entités</option>
          {ENTITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as 'ALL' | RoleCode);
            setVisibleCount(50);
          }}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          <option value="ALL">Tous les rôles</option>
          {(Object.keys(ROLE_LABELS) as RoleCode[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
              <th className="text-left px-5 py-2.5">Date</th>
              <th className="text-left px-4 py-2.5">Action</th>
              <th className="text-left px-4 py-2.5">Entité</th>
              <th className="text-left px-4 py-2.5">Détail</th>
              <th className="text-left px-4 py-2.5">Acteur / Rôle</th>
              <th className="text-left px-5 py-2.5">Transition</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayed.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-500">
                  Aucune entrée ne correspond aux filtres sélectionnés.
                </td>
              </tr>
            ) : (
              displayed.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    {log.entityType}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{log.summary}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                    {log.actor} · {ROLE_LABELS[log.role] || log.role}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap max-w-[260px] truncate">
                    {log.beforeValue || '—'} → {log.afterValue || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > visibleCount && (
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 50)}
            className="text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            Afficher plus ({filtered.length - visibleCount} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
