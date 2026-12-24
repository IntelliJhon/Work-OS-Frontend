import { apiClient } from './client';

// Category campaigns: WhatsApp template sequences per category for Leads and Enquiry List contacts

export const CAMPAIGN_PARAMS = ['name', 'company', 'category', 'subcategory'] as const;
export type CampaignParam = typeof CAMPAIGN_PARAMS[number];
export const PARAM_LABELS: Record<CampaignParam, string> = { name: 'Contact name', company: 'Company', category: 'Category', subcategory: 'Subcategory' };

export type StopReason = 'replied' | 'interested' | 'demo' | 'not_interested' | 'opted_out' | 'converted' | 'lost' | 'removed' | 'manual' | 'finished';
export const STOP_LABELS: Record<StopReason, string> = {
  replied: 'Replied', interested: 'Interested', demo: 'Booked a demo', not_interested: 'Not interested', opted_out: 'Opted out',
  converted: 'Converted', lost: 'Lost', removed: 'Removed', manual: 'Stopped by staff', finished: 'Sequence finished',
};

export type StepHeaderType = 'video' | 'image';
// headerUrl: the video or image sent at the top of the message (templates that start with one)
export interface CampaignStep { id?: string; day: number; templateName: string; language: string; params: CampaignParam[]; headerType?: StepHeaderType | null; headerUrl?: string | null }
export interface CampaignTemplate { name: string; language: string; status: string; variables: number; header: string | null; buttons: string[] }
export interface CampaignSequence {
  id: string;
  category: string;
  active: boolean;
  repeatEveryDays: number | null;
  // Scheduled: when it switches itself on (empty once started)
  startAt: string | null;
  // Only the contacts of the start get it, then it switches itself off
  oneTime: boolean;
  steps: CampaignStep[];
  stats: {
    active: number; paused: number; stopped: Partial<Record<StopReason, number>>;
    // WAAU report totals for every message sent so far
    messages?: { sent: number; delivered: number; read: number; replied: number; failed: number };
  };
  updatedAt: string;
}
export interface CampaignEnrolment {
  id: string;
  sequenceId: string;
  kind: 'lead' | 'enquiry';
  refId: string;
  phone: string;
  name: string | null;
  company: string | null;
  category: string | null;
  status: 'active' | 'paused' | 'stopped';
  stopReason: StopReason | null;
  enrolledAt: string;
  stepsSent: number;
  nextSendAt: string | null;
  lastSentAt: string | null;
  lastError: string | null;
}
export interface TemplateSetStep extends CampaignStep { status: string; buttons: string[]; monthly: boolean }
export interface TemplateSet { name: string; language: string; approved: number; total: number; hasMonthly: boolean; steps: TemplateSetStep[] }
export interface CampaignPreview {
  total: number;
  willJoin: number;
  contacts: { kind: 'lead' | 'enquiry'; id: string; name: string; company: string | null; phone: string; subcategory: string | null; skip: string | null }[];
}
export interface CampaignReportContact {
  name: string | null; company: string | null; phone: string; category: string | null; subcategory: string | null; kind: 'lead' | 'enquiry';
  status: CampaignEnrolment['status']; stopReason: StopReason | null; messagesSent: number; lastTemplate: string | null; lastSentAt: string | null; nextSendAt: string | null;
  // unknown: WAAU counts deliveries per send, not always per number
  delivery: 'delivered' | 'failed' | 'unknown' | 'not_sent'; error: string | null; answer: string | null; answeredAt: string | null;
}
export interface CampaignReport {
  category: string; active: boolean; createdAt: string;
  messages: { sent: number; delivered: number; read: number; failed: number };
  contacts: CampaignReportContact[];
}
export interface SequenceInput { category: string; active: boolean; repeatEveryDays: number | null; startAt?: string | null; oneTime?: boolean; steps: CampaignStep[] }

const base = '/campaigns';
export const campaignsApi = {
  list: async () => (await apiClient.get<{ data: CampaignSequence[]; isAdmin: boolean }>(base)).data,
  save: async (id: string | null, input: SequenceInput) =>
    (id ? await apiClient.put<{ data: CampaignSequence }>(`${base}/${id}`, input) : await apiClient.post<{ data: CampaignSequence }>(base, input)).data.data,
  remove: async (id: string) => (await apiClient.delete(`${base}/${id}`)).data,
  templateSets: async () => (await apiClient.get<{ data: TemplateSet[] }>(`${base}/template-sets`, { timeout: 60_000 })).data.data,
  templates: async () => (await apiClient.get<{ data: CampaignTemplate[] }>(`${base}/templates`, { timeout: 60_000 })).data.data,
  uploadMedia: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return (await apiClient.post<{ data: { type: StepHeaderType; url: string } }>(`${base}/media`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180_000 })).data.data;
  },
  preview: async (category: string) => (await apiClient.get<{ data: CampaignPreview }>(`${base}/preview`, { params: { category } })).data.data,
  report: async (id: string) => (await apiClient.get<{ data: CampaignReport }>(`${base}/${id}/report`, { timeout: 60_000 })).data.data,
  enrolExisting: async (id: string) => (await apiClient.post<{ data: { enrolled: number; checked: number } }>(`${base}/${id}/enrol-existing`)).data.data,
  enrolments: async (filter: { sequenceId?: string; status?: string; refId?: string }) => {
    const params = Object.fromEntries(Object.entries(filter).filter(([, v]) => v));
    return (await apiClient.get<{ data: CampaignEnrolment[] }>(`${base}/enrolments`, { params })).data.data;
  },
  setEnrolment: async (id: string, action: 'pause' | 'resume' | 'stop') => (await apiClient.post<{ data: CampaignEnrolment }>(`${base}/enrolments/${id}/${action}`)).data.data,
};
