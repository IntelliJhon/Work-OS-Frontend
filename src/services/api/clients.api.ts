import { apiClient } from './client';

export interface ClientProfileName {
  first?: string;
  last?: string;
}

export interface ClientProfileAddress {
  city?: string;
  state?: string;
  country?: string;
  code?: string;
}

export interface ClientProfile {
  name?: ClientProfileName;
  address?: ClientProfileAddress;
  language?: string;
}

export interface ClientDocument {
  id: string;
  tenantId: string;
  clientId: string;
  name: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  uploaderName?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What a client answered to their expiry alert, sorted by the server */
export type ClientReplyKind = 'will_pay' | 'paid' | 'call' | 'stop' | 'question' | 'other' | 'media';

/** One bubble of the expiry alert chat: our alert, or the client's reply */
export interface ClientChatMessage {
  id: string;
  from: 'us' | 'client';
  at: string;
  text: string | null;
  footer?: string;
  button?: string;
  error?: string | null;
  mediaType?: 'voice' | 'image' | 'document' | null;
  mediaUrl?: string | null;
  kind?: ClientReplyKind | null;
  promisedDate?: string | null;
}

export interface ClientUser {
  id: string;
  email: string;
  profile?: ClientProfile;
  language?: string;
  created_at?: string;
  last_login?: number;
  expiry?: string;
  verified?: boolean;
  active?: boolean;
  country?: string;
  currency?: string;
  balance?: number;
  // Active WhatsApp channels and their conversation wallets (Partner Panel); null when the client has none
  conversationBalance?: number | null;
  conversationChannels?: { id: string; name: string; number: string; balance: number; currency: string }[];
  // WhatsApp alert to the team when its conversation wallet runs low
  lowBalanceAlert?: boolean;
  // When the client's own payment is next due (YYYY-MM-DD); null = their WhatsApp follows the panel expiry
  paymentDueDate?: string | null;
  // Newest reply to an expiry alert in the last 14 days
  lastReply?: { kind: ClientReplyKind | null; promisedDate: string | null; at: string } | null;
  crm_api_key?: string;
  comment?: string;
  commentAuthor?: string | null;
  commentUpdatedAt?: string | null;
  facebookDetails?: string;
  whatsappNumber?: string;
  onboardedAt?: string | null;
  onboardedBy?: string | null;
  onboardingExisting?: boolean;
  documents?: ClientDocument[];
  documentsCount?: number;
}

/** WAAU automation task balance: the last daily reading (Task Allotted / Consumed / Remaining) */
export interface TaskBalance {
  total: number | null;
  consumed: number | null;
  remaining: number | null;
  checkedAt: string | null;
  error: string | null;
  errorAt: string | null;
  watched: boolean;
}

export interface GetClientsResponse {
  success: boolean;
  // Automation task balances by Partner Panel account id, the alert limit and the TASK add-on
  taskBalances?: Record<string, TaskBalance>;
  taskLimit?: number;
  taskAddon?: { tasks: number; validity: string };
  // Admins may add balance to clients' wallets
  canTopUp?: boolean;
  // The agency's own Partner Panel wallets that client top-ups are paid from (null when unavailable)
  agencyWallets?: {
    main: { balance: number; currency: string; totalIn: number; totalOut: number } | null;
    conversation: { balance: number } | null;
    mainLimit: number;
    conversationLimit: number;
  } | null;
  company: string;
  slug: string;
  isOurCompany?: boolean;
  totalCount?: number;
  users: ClientUser[];
}

export interface SaveCommentResponse {
  success: boolean;
  note: {
    id: string;
    clientId: string;
    comment: string;
    authorName?: string;
    updatedAt: string;
  };
}

export interface OnboardingClient {
  id: string;
  tenantId: string;
  clientName: string;
  contactPerson?: string | null;
  email: string;
  phone?: string | null;
  country?: string | null;
  stage: 'initiation' | 'requirements' | 'configuration' | 'testing' | 'ready_to_launch' | 'completed' | string;
  status: 'in_progress' | 'pending_info' | 'on_hold' | 'completed' | string;
  assignedTo?: string | null;
  targetDate?: string | null;
  notes?: string | null;
  category?: string | null;
  subcategory?: string | null;
  usesSoftware?: boolean | null;
  softwareName?: string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
  documents?: ClientDocument[];
  documentsCount?: number;
}

export interface GetOnboardingClientsResponse {
  success: boolean;
  data: OnboardingClient[];
}

export interface CreateOnboardingClientPayload {
  category?: string | null;
  subcategory?: string | null;
  usesSoftware?: boolean | null;
  softwareName?: string | null;
  clientName: string;
  contactPerson?: string;
  email: string;
  phone?: string;
  country?: string;
  stage?: string;
  status?: string;
  assignedTo?: string;
  targetDate?: string;
  notes?: string;
}

export interface UpdateOnboardingClientPayload {
  category?: string | null;
  subcategory?: string | null;
  usesSoftware?: boolean | null;
  softwareName?: string | null;
  clientName?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  country?: string;
  stage?: string;
  status?: string;
  assignedTo?: string;
  targetDate?: string;
  notes?: string;
}

export interface AddDocumentPayload {
  name: string;
  fileName: string;
  fileUrl: string;
  fileType?: string;
  fileSize?: number;
}

export interface EnquiryClient {
  id: string;
  tenantId: string;
  clientName: string;
  number: string;
  email?: string | null;
  remarks?: string | null;
  sourceSheetName?: string | null;
  category?: string | null;
  subcategory?: string | null;
  usesSoftware?: boolean | null;
  softwareName?: string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEnquiryPayload {
  category?: string | null;
  subcategory?: string | null;
  usesSoftware?: boolean | null;
  softwareName?: string | null;
  clientName: string;
  number: string;
  email?: string;
  remarks?: string;
  sourceSheetName?: string;
}

export interface BulkImportEnquiriesPayload {
  items: Array<{
    category?: string | null;
    subcategory?: string | null;
    usesSoftware?: boolean | null;
    softwareName?: string | null;
    clientName: string;
    number: string;
    email?: string;
    remarks?: string;
    sourceSheetName?: string;
  }>;
  sourceSheetName?: string;
}

export interface UpdateEnquiryPayload {
  category?: string | null;
  subcategory?: string | null;
  usesSoftware?: boolean | null;
  softwareName?: string | null;
  clientName?: string;
  number?: string;
  email?: string;
  remarks?: string;
}

export interface WalletTopupLog {
  id: string;
  createdAt: string;
  clientId: string;
  clientName: string | null;
  wallet: 'main' | 'conversation' | 'tasks';
  channelNumber: string | null;
  amount: number;
  note: string | null;
  status: 'done' | 'failed';
  error: string | null;
  source: 'button' | 'ai';
  addedBy: string | null;
}

export const clientsApi = {
  getWalletTopups: async (params: { from?: string; to?: string }) =>
    (await apiClient.get<{ success: boolean; topups: WalletTopupLog[] }>('/clients/wallet-topups', { params })).data,

  list: async (): Promise<GetClientsResponse> => {
    const { data } = await apiClient.get<GetClientsResponse>('/clients');
    return data;
  },

  topUpWallet: async (clientId: string, input: { wallet: 'main' | 'conversation'; channelId?: string; amount: number; note?: string; clientName: string }) =>
    (await apiClient.post<{ success: boolean; balance: number | null }>(`/clients/${clientId}/wallet-topup`, input, { timeout: 60_000 })).data,

  refreshTasks: async (clientId: string, name: string) =>
    (await apiClient.post<{ success: boolean; total: number; consumed: number; remaining: number }>(`/clients/${clientId}/tasks/refresh`, { name }, { timeout: 60_000 })).data,
  addTasks: async (clientId: string, clientName: string) =>
    (await apiClient.post<{ success: boolean; added: number; remaining: number | null }>(`/clients/${clientId}/tasks/add`, { clientName }, { timeout: 90_000 })).data,
  setTaskAlert: async (clientId: string, on: boolean, name: string) =>
    (await apiClient.put<{ success: boolean; on: boolean }>(`/clients/${clientId}/task-alert`, { on, name })).data,

  getChat: async (clientId: string) =>
    (await apiClient.get<{ success: boolean; messages: ClientChatMessage[] }>(`/clients/${clientId}/chat`)).data.messages,
  setPaymentDate: async (clientId: string, date: string | null, name: string) =>
    (await apiClient.put<{ success: boolean; paymentDueDate: string | null }>(`/clients/${clientId}/payment-date`, { date, name })).data,
  setLowBalanceAlert: async (clientId: string, on: boolean, name: string) =>
    (await apiClient.put<{ success: boolean; on: boolean }>(`/clients/${clientId}/low-balance-alert`, { on, name })).data,

  saveComment: async (clientId: string, comment: string): Promise<SaveCommentResponse> => {
    const { data } = await apiClient.post<SaveCommentResponse>(`/clients/${clientId}/comments`, { comment });
    return data;
  },

  sendOnboardingCompleted: async (clientId: string, phone: string, again: boolean) =>
    (await apiClient.post<{ success: boolean; whatsappNumber: string; onboardedAt: string; onboardedBy: string | null }>(`/clients/${clientId}/onboarding-completed`, { phone, again })).data,
  saveFacebookDetails: async (clientId: string, facebookDetails: string) =>
    (await apiClient.post<{ success: boolean; facebookDetails: string }>(`/clients/${clientId}/facebook`, { facebookDetails })).data,

  getClientDocuments: async (clientId: string): Promise<{ success: boolean; data: ClientDocument[] }> => {
    const { data } = await apiClient.get<{ success: boolean; data: ClientDocument[] }>(`/clients/${clientId}/documents`);
    return data;
  },

  uploadClientFiles: async (clientId: string, files: File[], name?: string): Promise<{ success: boolean; data: ClientDocument[] }> => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });
    if (name) {
      formData.append('name', name);
    }
    const { data } = await apiClient.post<{ success: boolean; data: ClientDocument[] }>(`/clients/${clientId}/documents`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data;
  },

  addClientDocumentUrl: async (clientId: string, payload: AddDocumentPayload): Promise<{ success: boolean; data: ClientDocument[] }> => {
    const { data } = await apiClient.post<{ success: boolean; data: ClientDocument[] }>(`/clients/${clientId}/documents`, payload);
    return data;
  },

  deleteClientDocument: async (clientId: string, documentId: string): Promise<{ success: boolean; message: string }> => {
    const { data } = await apiClient.delete<{ success: boolean; message: string }>(`/clients/${clientId}/documents/${documentId}`);
    return data;
  },

  /**
   * Opens or downloads a stored document. The API needs the login token, which a plain link in a new
   * tab would not send, so the file (or its signed link, via ?as=link) is fetched here first.
   */
  openClientDocument: async (clientId: string, doc: ClientDocument, mode: 'view' | 'download'): Promise<void> => {
    // Open the tab now, while the click still counts as a user action (popup blockers)
    const tab = mode === 'view' ? window.open('', '_blank') : null;
    try {
      const { data } = await apiClient.get<Blob>(`/clients/${clientId}/documents/${doc.id}/${mode}`, {
        params: { as: 'link' },
        responseType: 'blob',
      });
      let href: string;
      if (data.type.includes('application/json')) {
        href = JSON.parse(await data.text()).url;
      } else {
        href = URL.createObjectURL(data);
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
      }
      if (tab) {
        tab.location.href = href;
        return;
      }
      const link = document.createElement('a');
      link.href = href;
      link.download = doc.fileName;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      tab?.close();
      throw err;
    }
  },

  getOnboardingList: async (): Promise<GetOnboardingClientsResponse> => {
    const { data } = await apiClient.get<GetOnboardingClientsResponse>('/clients/onboarding');
    return data;
  },

  createOnboardingClient: async (payload: CreateOnboardingClientPayload): Promise<{ success: boolean; data: OnboardingClient }> => {
    const { data } = await apiClient.post<{ success: boolean; data: OnboardingClient }>('/clients/onboarding', payload);
    return data;
  },

  updateOnboardingClient: async (id: string, payload: UpdateOnboardingClientPayload): Promise<{ success: boolean; data: OnboardingClient }> => {
    const { data } = await apiClient.patch<{ success: boolean; data: OnboardingClient }>(`/clients/onboarding/${id}`, payload);
    return data;
  },

  deleteOnboardingClient: async (id: string): Promise<{ success: boolean; message: string }> => {
    const { data } = await apiClient.delete<{ success: boolean; message: string }>(`/clients/onboarding/${id}`);
    return data;
  },

  getEnquiryList: async (): Promise<{ success: boolean; data: EnquiryClient[] }> => {
    const { data } = await apiClient.get<{ success: boolean; data: EnquiryClient[] }>('/clients/enquiries');
    return data;
  },

  createEnquiryClient: async (payload: CreateEnquiryPayload): Promise<{ success: boolean; data: EnquiryClient }> => {
    const { data } = await apiClient.post<{ success: boolean; data: EnquiryClient }>('/clients/enquiries', payload);
    return data;
  },

  importEnquiryClientsBulk: async (payload: BulkImportEnquiriesPayload): Promise<{ success: boolean; count: number; data: EnquiryClient[] }> => {
    const { data } = await apiClient.post<{ success: boolean; count: number; data: EnquiryClient[] }>('/clients/enquiries/import', payload);
    return data;
  },

  updateEnquiryClient: async (id: string, payload: UpdateEnquiryPayload): Promise<{ success: boolean; data: EnquiryClient }> => {
    const { data } = await apiClient.put<{ success: boolean; data: EnquiryClient }>(`/clients/enquiries/${id}`, payload);
    return data;
  },

  deleteEnquiryClient: async (id: string): Promise<{ success: boolean; message: string }> => {
    const { data } = await apiClient.delete<{ success: boolean; message: string }>(`/clients/enquiries/${id}`);
    return data;
  },

  // Move an enquiry to Onboarding Clients
  moveEnquiryToOnboarding: async (id: string): Promise<{ success: boolean }> => {
    const { data } = await apiClient.post<{ success: boolean }>(`/clients/enquiries/${id}/move-to-onboarding`);
    return data;
  },
};
