import { apiClient } from './client';

// The Agent (LeadsNDeals Admins): database Q&A chat, proposals in the company template, and the Agent's memory

export interface AgentChatItem { id: string; role: 'user' | 'assistant'; text: string; steps: string[]; proposals: string[]; createdAt: string }
export interface AgentChat { id: string; title: string; items: AgentChatItem[] }
export interface AgentChatSummary { id: string; title: string; updatedAt: string }

export interface ProposalData {
  date: string;
  toName: string;
  toLines: string[];
  salutation: string;
  subject: string;
  intro: string[];
  benefitsTitle: string;
  benefits: string[];
  specsTitle: string;
  specs: { label: string; value: string; note?: string }[];
  specsNote?: string;
  included: { title: string; items: string[] }[];
  support?: { title: string; badge?: string; items: string[] };
  highlight?: string;
  terms: string[];
  commercials: { title: string; items: { label: string; sub?: string; amount: number; unit?: string }[]; totalLabel?: string; total?: number }[];
  summary: { label: string; amount: number }[];
  gstPercent: number;
  totalLabel: string;
  milestones: { label: string; sub?: string; amount: number }[];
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
  send: async (text: string, conversationId?: string) =>
    (await apiClient.post<{ data: AgentChat }>(`${base}/chat`, { text, conversationId }, { timeout: 600_000 })).data.data,
  memory: async () => (await apiClient.get<{ data: CompanyProfile }>(`${base}/memory`)).data.data,
  saveMemory: async (p: CompanyProfile) => (await apiClient.put<{ data: CompanyProfile }>(`${base}/memory`, p, { timeout: 60_000 })).data.data,
  proposals: async () => (await apiClient.get<{ data: ProposalSummary[] }>(`${base}/proposals`)).data.data,
  proposal: async (id: string) => (await apiClient.get<{ data: Proposal }>(`${base}/proposals/${id}`)).data.data,
  removeProposal: async (id: string) => (await apiClient.delete(`${base}/proposals/${id}`)).data,
};

export const rupees = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
