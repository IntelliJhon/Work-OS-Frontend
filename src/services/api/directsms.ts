import { apiClient } from './client';

// DirectSMS clients (LeadsNDeals workspace): accounts on crm.directsms.in with balances read every hour

export type NotifyVia = 'whatsapp' | 'email' | 'both';
export const NOTIFY_LABELS: Record<NotifyVia, string> = { whatsapp: 'WhatsApp', email: 'Email', both: 'WhatsApp + Email' };

/** Balance limits (transactional credits) for the colours */
export const LOW_BALANCE = 20_000;
export const VERY_LOW_BALANCE = 5_000;
export const EXPIRY_WARN_DAYS = 30;

export interface DirectSmsClient {
  id: string;
  name: string;
  company: string | null;
  mobile: string | null;
  otpMobile: string | null;
  email: string | null;
  accountStatus: string | null;
  activationDate: string | null;
  expiryDate: string | null;
  lastRecharge: string | null;
  apiUser: string | null;
  hasKey: boolean;
  keyHint: string | null;
  ccode: string | null;
  notifyVia: NotifyVia;
  notes: string | null;
  transBal: number | null;
  otpBal: number | null;
  promoBal: number | null;
  dltBal: number | null;
  balanceAt: string | null;
  balanceError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DirectSmsInput {
  name: string;
  company?: string | null;
  mobile?: string | null;
  otpMobile?: string | null;
  email?: string | null;
  accountStatus?: string | null;
  activationDate?: string | null;
  expiryDate?: string | null;
  lastRecharge?: string | null;
  apiUser?: string | null;
  apiKey?: string | null;
  ccode?: string | null;
  notifyVia?: NotifyVia;
  notes?: string | null;
}

export interface DirectSmsReport {
  day: string;
  sent: number; delivered: number; failed: number; pending: number;
  undelivered: number; ndncDenied: number; blocked: number; drNotAvailable: number;
  deliveryPct: number | null;
}

const base = '/directsms';
export const directsmsApi = {
  list: async () => (await apiClient.get<{ data: DirectSmsClient[]; canManage: boolean }>(base)).data,
  create: async (input: DirectSmsInput) => (await apiClient.post<{ data: DirectSmsClient }>(base, input)).data.data,
  update: async (id: string, input: Partial<DirectSmsInput>) => (await apiClient.put<{ data: DirectSmsClient }>(`${base}/${id}`, input)).data.data,
  remove: async (id: string) => (await apiClient.delete(`${base}/${id}`)).data,
  importMany: async (items: DirectSmsInput[]) => (await apiClient.post<{ data: { added: number; updated: number } }>(`${base}/import`, { items }, { timeout: 120_000 })).data.data,
  refresh: async (id: string) => (await apiClient.post<{ data: DirectSmsClient }>(`${base}/${id}/refresh`, undefined, { timeout: 60_000 })).data.data,
  refreshAll: async () => (await apiClient.post<{ data: { checked: number; ok: number; failed: number } }>(`${base}/refresh-all`, undefined, { timeout: 180_000 })).data.data,
  report: async (id: string, date: string) => (await apiClient.get<{ data: DirectSmsReport }>(`${base}/${id}/report`, { params: { date }, timeout: 60_000 })).data.data,
};

/** Days from today to a YYYY-MM-DD date (negative = past) */
export const daysLeft = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000);
};

export type Health = 'red' | 'yellow' | 'green' | 'unknown';
/** Red = expired / balance very low · Yellow = balance below 20,000 / expiring in 30 days · Green = all OK */
export const health = (c: DirectSmsClient): { level: Health; reasons: string[] } => {
  const reasons: string[] = []; let level: Health = 'green';
  const days = daysLeft(c.expiryDate);
  const bal = c.transBal;
  const bump = (l: Health) => { if (l === 'red' || (l === 'yellow' && level === 'green')) level = l; };
  if (days != null && days < 0) { bump('red'); reasons.push('Expired'); }
  else if (days != null && days <= EXPIRY_WARN_DAYS) { bump('yellow'); reasons.push(`Expires in ${days} day${days === 1 ? '' : 's'}`); }
  if (bal != null && bal < VERY_LOW_BALANCE) { bump('red'); reasons.push('Balance very low'); }
  else if (bal != null && bal < LOW_BALANCE) { bump('yellow'); reasons.push('Balance below 20,000'); }
  if (bal == null && days == null) level = 'unknown';
  return { level, reasons };
};
