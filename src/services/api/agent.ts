import { apiClient } from './client';

// The Agent (LeadsNDeals Admins): database Q&A chat, proposals in the company template, and the Agent's memory

export interface AgentChatItem { id: string; role: 'user' | 'assistant'; text: string; files: string[]; steps: string[]; proposals: string[]; createdAt: string }
export interface AgentChat { id: string; title: string; items: AgentChatItem[] }
export interface AgentChatSummary { id: string; title: string; updatedAt: string }

export type ProposalBlock =
  | { type: 'paragraph'; title?: string; text: string }
  | { type: 'bullets'; title: string; badge?: string; numbered?: boolean; items: { label?: string; text: string }[] }
  | { type: 'cards'; title: string; badge?: string; cards: { title: string; icon?: string; items: string[]; example?: string }[] }
  | { type: 'specs'; title: string; items: { label: string; value: string; note?: string }[]; note?: string }
  | { type: 'table'; title: string; columns: string[]; rows: string[][]; highlightRow?: number; note?: string }
  | { type: 'steps'; title: string; steps: string[]; caption?: string }
  | { type: 'checklist'; title: string; items: string[]; note?: string }
  | { type: 'quote'; title: string; text: string; caption?: string }
  | { type: 'chips'; title: string; items: string[]; note?: string }
  | { type: 'callout'; text: string; tone?: 'info' | 'offer' | 'warning' };

export interface ProposalData {
  date: string;
  toName: string;
  toLines: string[];
  salutation: string;
  subject: string;
  intro: string[];
  objective?: string;
  blocks?: ProposalBlock[];
  // older proposals
  benefitsTitle?: string;
  benefits?: string[];
  specsTitle?: string;
  specs?: { label: string; value: string; note?: string }[];
  specsNote?: string;
  included?: { title: string; items: string[] }[];
  support?: { title: string; badge?: string; items: string[] };
  highlight?: string;
  commercials: { title: string; items: { label: string; sub?: string; amount: number; unit?: string; type?: string; was?: number; amountText?: string }[]; totalLabel?: string; total?: number }[];
  summary: { label: string; amount: number }[];
  summaryTitle?: string;
  summaryNote?: string;
  gstPercent: number;
  totalLabel: string;
  milestones: { label: string; sub?: string; amount: number }[];
  terms: string[];
  validity?: string;
  closing: string;
  acceptedBy?: string;
}
export interface Proposal {
  id: string;
  clientName: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  data: ProposalData;
  totals: { subtotal: number; gst: number; total: number };
}
export interface ProposalSummary { id: string; clientName: string; title: string; createdAt: string; updatedAt: string }

export interface CompanyProfile {
  companyName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  brands: string;
  bank: { holder: string; bankName: string; accountNo: string; ifsc: string; branch: string };
  signatory: { name: string; designation: string };
  gstPercent: number;
  paymentNote: string;
  defaultTerms: string[];
  notes: string;
  logo: string | null;
  signature: string | null;
}

const base = '/agent';
export const agentApi = {
  conversations: async () => (await apiClient.get<{ data: AgentChatSummary[]; available: boolean }>(`${base}/conversations`)).data,
  conversation: async (id: string) => (await apiClient.get<{ data: AgentChat }>(`${base}/conversations/${id}`)).data.data,
  removeConversation: async (id: string) => (await apiClient.delete(`${base}/conversations/${id}`)).data,
  /** files: PDFs / images sent as they are; sheets: spreadsheets already read in the browser (CSV per sheet) */
  send: async (text: string, conversationId: string | undefined, files: File[], sheets: { name: string; text: string }[], runId?: string) => {
    const form = new FormData();
    form.append('text', text);
    if (runId) form.append('runId', runId);
    if (conversationId) form.append('conversationId', conversationId);
    if (sheets.length) form.append('sheets', JSON.stringify(sheets));
    files.forEach((f) => form.append('files', f));
    return (await apiClient.post<{ data: AgentChat }>(`${base}/chat`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 600_000 })).data.data;
  },
  /** Stops the run in progress; the send call then returns with a "Stopped" reply */
  stop: async (runId: string) => (await apiClient.post(`${base}/chat/stop`, { runId })).data,
  memory: async () => (await apiClient.get<{ data: CompanyProfile }>(`${base}/memory`)).data.data,
  saveMemory: async (p: CompanyProfile) => (await apiClient.put<{ data: CompanyProfile }>(`${base}/memory`, p, { timeout: 60_000 })).data.data,
  proposals: async () => (await apiClient.get<{ data: ProposalSummary[] }>(`${base}/proposals`)).data.data,
  proposal: async (id: string) => (await apiClient.get<{ data: Proposal }>(`${base}/proposals/${id}`)).data.data,
  removeProposal: async (id: string) => (await apiClient.delete(`${base}/proposals/${id}`)).data,
};

export const rupees = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
