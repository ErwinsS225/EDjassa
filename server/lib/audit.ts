import type { RoleCode } from '../../shared/types.ts';
import { generateId, type loadState } from '../store.ts';

export interface AuditActor {
  name: string;
  role: RoleCode;
}

export function pushAudit(
  state: ReturnType<typeof loadState>,
  action: string,
  entityType: ReturnType<typeof loadState>['auditLogs'][number]['entityType'],
  entityId: string,
  summary: string,
  beforeValue: string | null = null,
  afterValue: string | null = null,
  actorInfo?: AuditActor
) {
  state.auditLogs.unshift({
    id: generateId('aud'),
    actor: actorInfo?.name || 'Opérateur Admin',
    role: actorInfo?.role || state.settings.activeDemoRole,
    action,
    entityType,
    entityId,
    summary,
    beforeValue,
    afterValue,
    createdAt: new Date().toISOString(),
  });
}

export function escapeCsvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",;\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
