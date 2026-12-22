import type {
  AttributionCandidate,
  DashboardMetrics,
  DatabaseState,
  DuplicateMatch,
  RoleCode,
  StaffSubOrder,
  Supplier,
  SupplierOffer,
} from '../../shared/types.ts';

export interface AuthUser {
  userId: string;
  email: string;
  displayName: string;
  role: RoleCode;
  effectiveRole: RoleCode;
  authSource: 'supabase' | 'local_admin';
}

export interface AuthStatus {
  supabaseConfigured: boolean;
  supabaseAuthReady: boolean;
  localAdminConfigured: boolean;
  envPasscodeActive: boolean;
  localAdminEmailHint: string | null;
  needsInitialSetup: boolean;
}

export interface EnrichedSupplier extends Supplier {
  reliability: {
    rate: number;
    total: number;
    confirmed: number;
    rejected: number;
    delivered: number;
  };
  offerCount: number;
  dueBalanceXof: number;
  paidTotalXof: number;
}

export interface EnrichedOffer extends SupplierOffer {
  availableToSell: number;
  isStale: boolean;
}

export interface BootstrapPayload extends Omit<DatabaseState, 'suppliers' | 'offers' | 'subOrders'> {
  subOrders: StaffSubOrder[];
  suppliers: EnrichedSupplier[];
  offers: EnrichedOffer[];
  metrics: DashboardMetrics;
  currentUser?: AuthUser;
}

// Token maintenu uniquement en mémoire JS (jamais stocké en localStorage/sessionStorage)
let activeBearerToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setApiToken(token: string | null) {
  activeBearerToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedHandler = handler;
}

function authHeaders(extra?: HeadersInit): HeadersInit {
  const base: Record<string, string> = { 'Content-Type': 'application/json' };
  if (activeBearerToken) {
    base.Authorization = `Bearer ${activeBearerToken}`;
  }
  return { ...base, ...(extra as Record<string, string> | undefined) };
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: authHeaders(options?.headers),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (res.status === 401 && onUnauthorizedHandler && !url.startsWith('/api/v1/auth/')) {
    onUnauthorizedHandler();
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Erreur réseau (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  authStatus: () => request<AuthStatus>('/api/v1/auth/status'),
  authMe: () => request<{ authenticated: boolean; user: AuthUser }>('/api/v1/auth/me'),
  authSetupAdmin: (payload: { email: string; displayName: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/v1/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  authLogin: (payload: { email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  authLogout: () => request<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' }),

  bootstrap: () => request<BootstrapPayload>('/api/v1/bootstrap'),
  dashboard: (period: string) => request<DashboardMetrics>(`/api/v1/dashboard?period=${encodeURIComponent(period)}`),
  sweepStaleStock: () => request<{ expiredCount: number }>('/api/v1/inventory/sweep-stale', { method: 'POST' }),
  resetDemo: () => request<{ ok: boolean }>('/api/v1/demo/reset', { method: 'POST' }),

  createSupplier: (payload: Record<string, unknown>) =>
    request<Supplier>('/api/v1/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id: string, payload: Record<string, unknown>) =>
    request<Supplier>(`/api/v1/suppliers/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  addSupplierNote: (id: string, payload: { content: string; channel: string }) =>
    request(`/api/v1/suppliers/${id}/notes`, { method: 'POST', body: JSON.stringify(payload) }),

  createCategory: (payload: Record<string, unknown>) =>
    request('/api/v1/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id: string, payload: Record<string, unknown>) =>
    request(`/api/v1/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  checkDuplicates: (payload: Record<string, unknown>) =>
    request<{ matches: DuplicateMatch[] }>('/api/v1/catalog/check-duplicates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createProduct: (payload: Record<string, unknown>) =>
    request('/api/v1/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id: string, payload: Record<string, unknown>) =>
    request(`/api/v1/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  attachOffer: (payload: Record<string, unknown>) =>
    request('/api/v1/offers', { method: 'POST', body: JSON.stringify(payload) }),
  checkStock: (offerId: string, payload: Record<string, unknown>) =>
    request(`/api/v1/offers/${offerId}/check-stock`, { method: 'POST', body: JSON.stringify(payload) }),

  createOrder: (payload: Record<string, unknown>) =>
    request<{ order: { id: string; reference: string }; deliveryConfirmationCode: string }>('/api/v1/orders', { method: 'POST', body: JSON.stringify(payload) }),
  reissueDeliveryCode: (orderId: string) =>
    request<{ deliveryConfirmationCode: string }>(`/api/v1/orders/${orderId}/delivery-code`, { method: 'POST' }),
  getCandidates: (subOrderId: string) =>
    request<{ candidates: AttributionCandidate[] }>(`/api/v1/suborders/${subOrderId}/candidates`),
  assignSubOrder: (subOrderId: string, payload: { offerId: string; mode: string; reason?: string }) =>
    request(`/api/v1/suborders/${subOrderId}/assign`, { method: 'POST', body: JSON.stringify(payload) }),
  transitionSubOrder: (subOrderId: string, payload: Record<string, unknown>) =>
    request(`/api/v1/suborders/${subOrderId}/transition`, { method: 'POST', body: JSON.stringify(payload) }),

  previewWhatsApp: (payload: { supplierId: string; subOrderId?: string | null; templateType: string }) =>
    request<{ message: string; waUrl: string; phone: string }>('/api/v1/communications/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logCommunication: (payload: Record<string, unknown>) =>
    request('/api/v1/communications/log', { method: 'POST', body: JSON.stringify(payload) }),

  createCourier: (payload: Record<string, unknown>) =>
    request('/api/v1/couriers', { method: 'POST', body: JSON.stringify(payload) }),
  updateZone: (id: string, payload: Record<string, unknown>) =>
    request(`/api/v1/zones/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  collectPayment: (id: string, payload: Record<string, unknown>) =>
    request(`/api/v1/payments/${id}/collect`, { method: 'POST', body: JSON.stringify(payload) }),
  refundPayment: (
    id: string,
    payload: { subOrderId: string | null; amountXof: number; reference: string; note: string }
  ) => request(`/api/v1/payments/${id}/refund`, { method: 'POST', body: JSON.stringify(payload) }),
  createSettlement: (payload: Record<string, unknown>) =>
    request('/api/v1/settlements', { method: 'POST', body: JSON.stringify(payload) }),
  createExpense: (payload: Record<string, unknown>) =>
    request('/api/v1/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  downloadFinanceCsv: async () => {
    const res = await fetch('/api/v1/finance/export-csv', {
      headers: activeBearerToken ? { Authorization: `Bearer ${activeBearerToken}` } : undefined,
    });
    if (!res.ok) throw new Error(`Export refusé (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'babisource-grand-livre-fcfa.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  updateSettings: (payload: Record<string, unknown>) =>
    request('/api/v1/settings', { method: 'PATCH', body: JSON.stringify(payload) }),

  supabaseStatus: () =>
    request<{
      status: 'connected' | 'schema_missing' | 'not_configured' | 'error';
      url: string | null;
      usingServiceRole: boolean;
      bridgeActive: boolean;
      message: string;
      tablesFound: number;
      tablesExpected: number;
      rowCounts: Record<string, number>;
    }>('/api/v1/supabase/status'),
  supabaseSql: (file: '001' | '002' = '001') =>
    request<{ file: '001' | '002'; sql: string }>(`/api/v1/supabase/sql?file=${file}`),
  supabaseSync: (seedIfEmpty = false) =>
    request<{
      status: 'connected' | 'schema_missing' | 'not_configured' | 'error';
      bridgeActive: boolean;
      message: string;
      tablesFound: number;
      tablesExpected: number;
    }>('/api/v1/supabase/sync', { method: 'POST', body: JSON.stringify({ seedIfEmpty }) }),
};
