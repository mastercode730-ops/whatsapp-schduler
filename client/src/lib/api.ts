const TOKEN_KEY = 'pulsewa_auth_token';

export function getAuthToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token: string) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export function resolveAppUrl(path: string): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.replace(/^\/+/, '');
  return `./${clean}`;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (!(options?.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(resolveAppUrl(url), {
    ...options,
    headers: {
      ...headers,
      ...(options?.headers as Record<string, string> | undefined),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.includes('/api/auth/login')) {
    setAuthToken('');
    if (unauthorizedHandler) unauthorizedHandler();
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  login: (username: string, password: string) =>
    request<{ token: string; user: import('../types').AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getMe: () => request<{ user: import('../types').AuthUser }>('/api/auth/me'),
  logout: () => request<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Dashboard
  getDashboard: () => request<import('../types').DashboardData>('/api/dashboard'),

  // Contacts
  getContacts: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{
      items: import('../types').Contact[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/api/contacts?${qs.toString()}`);
  },
  getContactFacets: (zone?: string, district?: string) => {
    const qs = new URLSearchParams();
    if (zone) qs.set('zone', zone);
    if (district) qs.set('district', district);
    return request<import('../types').ContactFacets>(`/api/contacts/facets?${qs.toString()}`);
  },
  createContact: (payload: Partial<import('../types').Contact>) =>
    request<import('../types').Contact>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateContact: (id: number, payload: Partial<import('../types').Contact>) =>
    request<import('../types').Contact>(`/api/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteContact: (id: number) =>
    request<{ success: boolean }>(`/api/contacts/${id}`, { method: 'DELETE' }),
  bulkDeleteContacts: (payload: { ids?: number[]; deleteAll?: boolean }) =>
    request<{ deleted: number }>('/api/contacts/bulk-delete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getWorkspaceExcel: (previewFile?: string, sheetName?: string) => {
    const qs = new URLSearchParams();
    if (previewFile) qs.set('previewFile', previewFile);
    if (sheetName) qs.set('sheetName', sheetName);
    return request<{
      files: { name: string; size: number; modifiedAt: string }[];
      preview?: any;
    }>(`/api/contacts/workspace-excel?${qs.toString()}`);
  },
  importWorkspaceExcel: (payload: {
    fileName: string;
    sheetName?: string;
    duplicateMode?: string;
    defaultTag?: string;
  }) =>
    request<{ success: boolean; summary: any }>('/api/contacts/import-workspace-excel', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  previewUploadedExcel: (file: File, sheetName?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (sheetName) fd.append('sheetName', sheetName);
    return request<any>('/api/contacts/import-preview', { method: 'POST', body: fd });
  },
  importUploadedExcel: (file: File, options: { sheetName?: string; duplicateMode?: string; defaultTag?: string }) => {
    const fd = new FormData();
    fd.append('file', file);
    if (options.sheetName) fd.append('sheetName', options.sheetName);
    if (options.duplicateMode) fd.append('duplicateMode', options.duplicateMode);
    if (options.defaultTag) fd.append('defaultTag', options.defaultTag);
    return request<{ success: boolean; summary: any }>('/api/contacts/import', {
      method: 'POST',
      body: fd,
    });
  },

  // Templates
  getTemplates: (search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<{ items: import('../types').MessageTemplate[] }>(`/api/templates${qs}`);
  },
  createTemplate: (payload: Partial<import('../types').MessageTemplate>) =>
    request<import('../types').MessageTemplate>('/api/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTemplate: (id: number, payload: Partial<import('../types').MessageTemplate>) =>
    request<import('../types').MessageTemplate>(`/api/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  duplicateTemplate: (id: number) =>
    request<import('../types').MessageTemplate>(`/api/templates/${id}/duplicate`, {
      method: 'POST',
    }),
  deleteTemplate: (id: number) =>
    request<{ success: boolean }>(`/api/templates/${id}`, { method: 'DELETE' }),
  uploadTemplateMedia: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ url: string; originalName: string; mimeType: string; size: number }>(
      '/api/templates/upload-media',
      { method: 'POST', body: fd }
    );
  },

  // Campaigns / Scheduler
  getCampaigns: (status?: string) => {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ items: import('../types').Campaign[] }>(`/api/campaigns${qs}`);
  },
  getAudienceCount: (payload: {
    audience_type: 'all' | 'filter' | 'manual';
    audience_filter?: import('../types').AudienceFilter;
    manual_contact_ids?: number[];
  }) =>
    request<{ count: number }>('/api/campaigns/audience-count', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createCampaign: (payload: any) =>
    request<import('../types').Campaign>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runCampaignNow: (id: number) =>
    request<{ success: boolean }>(`/api/campaigns/${id}/run-now`, { method: 'POST' }),
  pauseCampaign: (id: number) =>
    request<{ success: boolean }>(`/api/campaigns/${id}/pause`, { method: 'POST' }),
  resumeCampaign: (id: number) =>
    request<{ success: boolean }>(`/api/campaigns/${id}/resume`, { method: 'POST' }),
  cancelCampaign: (id: number) =>
    request<{ success: boolean }>(`/api/campaigns/${id}/cancel`, { method: 'POST' }),
  retryCampaignFailed: (id: number) =>
    request<{ success: boolean; retried: number }>(`/api/campaigns/${id}/retry-failed`, {
      method: 'POST',
    }),
  deleteCampaign: (id: number) =>
    request<{ success: boolean }>(`/api/campaigns/${id}`, { method: 'DELETE' }),
  getCampaignLogs: (id: number, params: { page?: number; limit?: number; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    return request<{
      items: import('../types').CampaignLog[];
      total: number;
      page: number;
      totalPages: number;
    }>(`/api/campaigns/${id}/logs?${qs.toString()}`);
  },

  // Settings & WhatsApp QR
  getSettings: () =>
    request<{
      settings: import('../types').AppSettings;
      worker: any;
      waQr?: import('../types').WaQrStatus;
    }>('/api/settings'),
  getWaQrStatus: () => request<import('../types').WaQrStatus>('/api/settings/wa-qr/status'),
  connectWaQr: () =>
    request<import('../types').WaQrStatus>('/api/settings/wa-qr/connect', { method: 'POST' }),
  disconnectWaQr: () =>
    request<import('../types').WaQrStatus>('/api/settings/wa-qr/disconnect', { method: 'POST' }),
  updateSettings: (payload: Partial<import('../types').AppSettings>) =>
    request<{ settings: import('../types').AppSettings; success: boolean }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testSend: (payload: { phone: string; template_id?: number }) =>
    request<any>('/api/settings/test-send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
